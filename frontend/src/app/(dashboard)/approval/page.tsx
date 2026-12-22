'use client';

// Legacy /approval route — redirects to the global Approval Workspace.
// Kept for backward compatibility with bookmarks and navigation links.

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useT } from '@/i18n';

export default function ApprovalLegacyRedirect() {
  const router = useRouter();
  const { m, t } = useT();
  useEffect(() => { router.replace('/approvals'); }, [router]);

  return (
    <div className="flex items-center justify-center h-full gap-3 text-muted-foreground">
      <Loader2 className="w-5 h-5 animate-spin" />
      <span className="text-sm">{t(m.nav.redirecting, { page: m.nav.items.approvalWorkspace })}</span>
    </div>
  );
}
