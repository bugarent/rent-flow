import type { Metadata } from "next";
import { AdminOperationsShell } from "@/components/admin/operations-shell";
import { PortalSessionProvider } from "@/components/auth/portal-session-provider";
import { AdminLocaleProvider } from "@/components/providers/admin-locale-context";
import { getAdminSession } from "@/lib/auth/sessions";
import { readAdminPreferences } from "@/lib/server/admin-preferences";
import {
  EMPTY_ADMIN_MODERATION_UNREAD,
  getAdminModerationUnread,
} from "@/lib/server/admin-moderation-unread";
import { defaultFxRates } from "@/lib/server/preferences";
import { cachedFxRates } from "@/lib/server/public-page-data";
import { softTimeout } from "@/lib/server/soft-timeout";

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true, noarchive: true },
};

export default async function AdminOperationsLayout({ children }: { children: React.ReactNode }) {
  const [{ locale, currency }, fxRates, session] = await Promise.all([
    readAdminPreferences(),
    softTimeout(cachedFxRates(), defaultFxRates(), 300),
    getAdminSession(),
  ]);

  const moderationUnread =
    session?.user?.role === "ADMIN"
      ? await softTimeout(getAdminModerationUnread(), EMPTY_ADMIN_MODERATION_UNREAD, 800)
      : EMPTY_ADMIN_MODERATION_UNREAD;

  return (
    <PortalSessionProvider portal="admin">
      <AdminLocaleProvider initialLocale={locale} initialCurrency={currency} fxRates={fxRates}>
        <AdminOperationsShell
          initialUnread={{
            moderation: moderationUnread.unreadTotal,
            partners: moderationUnread.partnersDirectory + moderationUnread.reviews,
          }}
        >
          {children}
        </AdminOperationsShell>
      </AdminLocaleProvider>
    </PortalSessionProvider>
  );
}
