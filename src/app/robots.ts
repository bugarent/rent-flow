import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/api/health",
          // Favicons and share images must stay crawlable even with a query string.
          "/favicon.ico",
          "/apple-touch-icon",
          "/brand/",
          "/images/",
          "/uploads/",
        ],
        disallow: [
          "/admin505",
          "/admin505/",
          "/partner-portal",
          "/partner-portal/",
          "/business-portal",
          "/business-portal/",
          "/account",
          "/account/",
          "/invoice",
          "/invoice/",
          "/reviews/",
          "/booking/view/",
          "/register",
          "/admin",
          "/vendor",
          "/api/",
          // Search, filter, and booking query URLs. Clean paths stay allowed.
          "/*?*",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
