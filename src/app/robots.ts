import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/api/health"],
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
