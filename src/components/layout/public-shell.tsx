"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { FooterContactConfig } from "@/lib/catalog/footer-contact";
import { isAdminPath, isBusinessPartnerPath, isPartnerPath } from "@/lib/routes";
import { useResolvedFooterContact } from "@/components/layout/use-resolved-footer-contact";
import { RouteLoadingSpinner } from "@/components/layout/route-loading-spinner";

const PublicChrome = dynamic(
  () => import("@/components/layout/public-chrome").then((mod) => mod.PublicChrome),
  { loading: () => <RouteLoadingSpinner /> },
);

export function PublicShell({
  children,
  footerContact,
  footerExtra,
}: {
  children: React.ReactNode;
  footerContact?: FooterContactConfig | null;
  footerExtra?: React.ReactNode;
}) {
  const pathname = usePathname() || "/";
  const contact = useResolvedFooterContact(footerContact);
  if (
    isAdminPath(pathname) ||
    isPartnerPath(pathname) ||
    isBusinessPartnerPath(pathname) ||
    pathname === "/invoice" ||
    pathname.startsWith("/invoice/")
  ) {
    return <div className="flex min-h-full flex-1 flex-col overflow-x-clip">{children}</div>;
  }

  /** Transparent header over a full-bleed photo: homepage and the tours pages. */
  const overlayHeader =
    pathname === "/" || pathname === "/tours" || pathname.startsWith("/tours/place/");

  return (
    <PublicChrome contact={contact} overlayHeader={overlayHeader} footerExtra={footerExtra}>
      {children}
    </PublicChrome>
  );
}
