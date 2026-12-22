import type { ComponentType } from 'react';
import {
  LayoutDashboard, Package, ClipboardList, RotateCcw, Users, ScrollText,
  Warehouse, PackagePlus, MapPin, Truck,
  CheckCircle2, RefreshCw, AlertTriangle,
  Tag, Settings, BarChart3, ShieldCheck, Database, Bell, Trash2, ListTodo,
  PackageCheck, Undo2, Building2, Handshake, ListChecks, GitBranch, BellRing,
  ClipboardList as PlanIcon, Boxes, BadgeCheck, ClipboardCheck, ArrowRightLeft, Box,
} from 'lucide-react';
import type { UserRole } from '@/types';
import type { Messages } from '@/i18n';
import type { ModuleKey } from '@/lib/feature-flags';

/**
 * The navigation model, in one place.
 *
 * The sidebar and the command palette must agree on what exists, who may see
 * it and what it is called, so the model lives here rather than inside the
 * sidebar component.
 */
export type NavLabel = keyof Messages['nav']['items'];
export type NavGroupKey = keyof Messages['nav']['groups'];

export interface NavItem {
  href: string;
  /** Key into m.nav.items — the visible text comes from the translation files. */
  label: NavLabel;
  icon: ComponentType<{ className?: string }>;
  roles?: UserRole[];
  /** Optional module (P7 7.1): hidden while switched off in System Settings → Modules. */
  module?: ModuleKey;
}

export interface NavGroup {
  group: NavGroupKey;
  items: NavItem[];
}

export const ADMIN: UserRole[] = ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER'];
export const WH: UserRole[] = ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER', 'WAREHOUSE_SUPERVISOR', 'WAREHOUSE_STAFF'];

export const NAV_GROUPS: NavGroup[] = [
  {
    group: 'overview',
    items: [
      { href: '/dashboard', label: 'dashboard', icon: LayoutDashboard },
      { href: '/work-queue', label: 'workQueue', icon: ListTodo, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER', 'WAREHOUSE_SUPERVISOR', 'WAREHOUSE_STAFF', 'DEPT_APPROVER', 'RTV_OFFICER', 'RMA_TEAM'] },
      { href: '/reports', label: 'reports', icon: BarChart3 },
      { href: '/planning', label: 'projectPlanning', icon: PlanIcon, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER', 'WAREHOUSE_SUPERVISOR', 'MGMT_VIEWER', 'FINANCE_VIEWER', 'AUDITOR'] },
    ],
  },
  {
    // CR-MASTER-001: Master Data group — only items backed by a real page/route are listed here.
    group: 'masterData',
    items: [
      { href: '/setup-checklist', label: 'setupChecklist', icon: ClipboardCheck, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER'] },
      { href: '/products', label: 'productMaster', icon: Tag, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER', 'WAREHOUSE_SUPERVISOR'] },
      { href: '/business-partners', label: 'businessPartners', icon: Handshake, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER', 'WAREHOUSE_SUPERVISOR'] },
      { href: '/warehouse-master', label: 'warehouseMaster', icon: Building2, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER', 'WAREHOUSE_SUPERVISOR', 'WAREHOUSE_STAFF'] },
      { href: '/users', label: 'users', icon: Users, roles: ADMIN },
      { href: '/roles', label: 'roles', icon: ShieldCheck, roles: ['SYSTEM_ADMIN'] },
      { href: '/settings', label: 'systemSettings', icon: Settings, roles: ['SYSTEM_ADMIN'] },
      { href: '/company-profile', label: 'companyProfile', icon: BadgeCheck, roles: ['SYSTEM_ADMIN'] },
      { href: '/system-master', label: 'listsCodes', icon: ListChecks, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER'] },
      // The published Thai Post list: everyone filling in an address needs it.
      { href: '/postal-codes', label: 'postalCodes', icon: MapPin },
      { href: '/approval-rules', label: 'approvalRules', icon: GitBranch, roles: ['SYSTEM_ADMIN'] },
      { href: '/notification-templates', label: 'notificationTemplates', icon: BellRing, roles: ['SYSTEM_ADMIN'] },
    ],
  },
  {
    group: 'warehouse',
    items: [
      { href: '/warehouse-layout', label: 'warehouseOperations', icon: Warehouse, roles: WH },
      { href: '/receiving', label: 'goodsReceiving', icon: PackagePlus, roles: WH },
      { href: '/putaway', label: 'putaway', icon: MapPin, roles: WH },
      // RQ17 / RQ18: boxes are floor work, same roles as putaway.
      { href: '/containers', label: 'containers', icon: Box, roles: WH },
      { href: '/inventory', label: 'inventory', icon: Package },
      // PR7: same legacy roles as the backend rule relocationRead (operators); the API enforces the real permission.
      { href: '/relocation', label: 'relocation', icon: ArrowRightLeft, roles: WH },
      // P4 4.2: approval sits in the outbound flow — approve, then allocate/fulfil.
      // Role list is deliberately its own (not WH): DEPT_APPROVER must keep seeing it.
      { href: '/approvals', label: 'approvalWorkspace', icon: ShieldCheck, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER', 'WAREHOUSE_SUPERVISOR', 'DEPT_APPROVER'] },
      { href: '/outbound/fulfillment', label: 'fulfillmentBoard', icon: Truck, roles: WH },
      { href: '/handover', label: 'handover', icon: CheckCircle2, roles: WH },
      { href: '/warehouse/returns', label: 'returnsInbound', icon: RefreshCw, roles: WH },
      // Phase 2: Stock Transfer, Stock Adjustment, Barcode Scanner and Cycle Count
      // (Step 5) are retired from navigation. Their pages still open as read-only history.
    ],
  },
  {
    // Same legacy roles as the backend access rules (mrpView / warrantyView); the API enforces the real permission.
    group: 'planning',
    items: [
      { href: '/mrp', label: 'materialPlanning', icon: Boxes, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER', 'WAREHOUSE_SUPERVISOR', 'MGMT_VIEWER'], module: 'mrp' },
      { href: '/warranty', label: 'warranty', icon: ShieldCheck, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER', 'WAREHOUSE_SUPERVISOR', 'RMA_TEAM', 'RTV_OFFICER'], module: 'warranty' },
    ],
  },
  {
    group: 'requester',
    items: [
      { href: '/requests', label: 'withdrawalRequests', icon: ClipboardList },
      { href: '/issued-items', label: 'issuedItems', icon: PackageCheck },
      { href: '/returns', label: 'pendingReturns', icon: Undo2 },
    ],
  },
  {
    // Step 4 (Use & Return): defective units go DOA → RTV → replacement, or to scrap.
    group: 'useReturn',
    items: [
      { href: '/doa', label: 'doa', icon: AlertTriangle, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER', 'RTV_OFFICER', 'RMA_TEAM'] },
      { href: '/rtv', label: 'rtvCases', icon: RotateCcw, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER', 'RTV_OFFICER'] },
      { href: '/scrap', label: 'scrap', icon: Trash2, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER', 'RTV_OFFICER', 'WAREHOUSE_SUPERVISOR'] },
    ],
  },
  {
    group: 'admin',
    items: [
      { href: '/data-io', label: 'importExport', icon: Database, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER', 'WAREHOUSE_SUPERVISOR'] },
      { href: '/notifications', label: 'notifications', icon: Bell },
      { href: '/audit', label: 'auditTrail', icon: ScrollText, roles: ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER', 'AUDITOR'] },
    ],
  },
];

/**
 * A nav item is current when the path is the item or sits beneath it. The
 * `/` + prefix test matters: without it `/requests` would also light up for
 * `/requests-archive`.
 */
export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + '/');
}


/**
 * The trail from the nav root to the current page.
 *
 * Built from the nav model, so a page does not have to pass anything: the
 * deepest nav item that covers the path becomes the trail's anchor, and any
 * remaining segments are added as the current leaf. A single-entry trail is
 * not rendered — it would only repeat the page title.
 */
export function breadcrumbTrail(
  pathname: string,
  m: Messages,
): { href: string; label: string }[] {
  // longest matching href wins, so /planning/project anchors on /planning
  const anchor = NAV_GROUPS.flatMap((g) => g.items.map((item) => ({ item, group: g.group })))
    .filter(({ item }) => isActive(pathname, item.href))
    .sort((a, b) => b.item.href.length - a.item.href.length)[0];

  if (!anchor) return [];

  const trail = [
    { href: anchor.item.href, label: m.nav.groups[anchor.group] },
    { href: anchor.item.href, label: m.nav.items[anchor.item.label] },
  ];
  // The group is not a route, so it points at its first page rather than 404.
  // Anything below the nav item is named by its own segment.
  const rest = pathname.slice(anchor.item.href.length).split('/').filter(Boolean);
  let href = anchor.item.href;
  for (const seg of rest) {
    href += `/${seg}`;
    const key = seg as keyof Messages['nav']['segments'];
    trail.push({ href, label: m.nav.segments[key] ?? seg.replace(/-/g, ' ') });
  }
  return trail;
}
