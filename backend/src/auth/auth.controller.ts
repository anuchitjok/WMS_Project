import { Controller, Post, Get, Body, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CurrentUser } from './decorators/current-user.decorator';
import { Roles } from './decorators/roles.decorator';
import { RolesGuard } from './guards/roles.guard';
import { UserRole } from '@prisma/client';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  // Brute-force protection: max 5 login attempts per minute per IP — always by IP,
  // even if the caller presents someone's valid token.
  @Throttle({ default: { limit: 5, ttl: 60_000, getTracker: (req: Record<string, any>) => `ip:${req.ip}` } })
  @ApiOperation({ summary: 'Login and receive JWT tokens' })
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.login(dto, req.ip);
  }

  @Post('register')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN, UserRole.WAREHOUSE_MANAGER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Register a new user (admin only)' })
  register(@Body() dto: RegisterDto, @CurrentUser() actor: any) {
    return this.authService.register(dto, actor);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token' })
  refresh(@Body('refreshToken') refreshToken: string) {
    return this.authService.refresh(refreshToken);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user profile' })
  getProfile(@CurrentUser('id') userId: string) {
    return this.authService.getProfile(userId);
  }

  @Get('permissions')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current effective permissions (live aggregation)' })
  getPermissions(@CurrentUser() user: any) {
    return {
      roleKey: user.roleKey,
      roleKeys: user.roleKeys,
      permissions: user.permissions,
      warehouseIds: user.warehouseIds,
      // `role` and `rbacAssigned` are what auth/access.ts `hasAccess` decides on:
      // a user with no DB role is still authorised by the legacy role enum. A
      // client that sees only `permissions` would hide features from exactly
      // those users, so both are published here. Additive — existing callers
      // are unaffected.
      role: user.role,
      rbacAssigned: !!user.rbacAssigned,
    };
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change own password (enforces policy)' })
  changePassword(
    @Body() body: ChangePasswordDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.authService.changePassword(userId, body.oldPassword, body.newPassword);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout — revoke current token' })
  logout(@Body('token') token: string, @CurrentUser('id') userId: string, @Req() req: Request) {
    // Revoke the bearer token actually used for this call (body token kept for compatibility).
    const header = req.headers?.authorization ?? '';
    const bearer = header.startsWith('Bearer ') ? header.slice(7) : undefined;
    return this.authService.logout(token || bearer || '', userId);
  }
}
