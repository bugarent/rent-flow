"use client";

import { usePathname } from "next/navigation";
import {
  AdminOperationsNav,
  type AdminNavUnreadSeed,
} from "@/components/admin/operations-nav";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { AdminUnreadTabBlink } from "@/components/admin/admin-unread-tab-blink";
import { ADMIN_LOGIN } from "@/lib/routes";

export function AdminOperationsShell({
  children,
  initialUnread,
}: {
  children: React.ReactNode;
  initialUnread?: Partial<AdminNavUnreadSeed> | null;
}) {
  const pathname = usePathname();
  const { locale } = useAdminLocale();
  if (pathname === ADMIN_LOGIN) {
    return <>{children}</>;
  }
  return (
    <div
      lang={locale}
      dir="ltr"
      className="flex min-h-screen min-w-0 flex-col overflow-x-clip bg-slate-100"
    >
      <AdminOperationsNav initialUnread={initialUnread} />
      <AdminUnreadTabBlink />
      <div className="min-w-0 flex-1 overflow-x-clip">{children}</div>
    </div>
  );
}
