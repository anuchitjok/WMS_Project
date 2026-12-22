import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: number | string;
  icon: LucideIcon;
  color?: 'blue' | 'green' | 'yellow' | 'red';
  subtitle?: string;
}

const colorMap = {
  blue: 'bg-info text-white',
  green: 'bg-primary text-white',
  yellow: 'bg-warning text-white',
  red: 'bg-destructive text-white',
};

export function StatCard({ title, value, icon: Icon, color = 'blue', subtitle }: StatCardProps) {
  return (
    <div className="bg-card rounded-xl border border-border p-5 shadow-sm flex items-center gap-4">
      <div className={cn('rounded-lg p-3 flex-shrink-0', colorMap[color])}>
        <Icon className="h-6 w-6" />
      </div>
      <div>
        <p className="text-sm font-medium text-muted-foreground">{title}</p>
        <p className="text-2xl font-bold text-foreground">{value.toLocaleString()}</p>
        {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
      </div>
    </div>
  );
}
