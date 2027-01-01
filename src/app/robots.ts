import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/*/admin", "/*/my", "/*/messages", "/*/notifications", "/*/profile"] }, sitemap: "https://tenderstock-reels.vercel.app/sitemap.xml" };
}
