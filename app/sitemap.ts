import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://www.drsheetalclinic.com"
  ).replace(/\/+$/, "");

  return [
    {
      url: baseUrl,
      lastModified: new Date("2026-12-23"),
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/online-consultation`,
      lastModified: new Date("2026-12-23"),
      changeFrequency: "monthly",
      priority: 0.9,
    },
  ];
}
