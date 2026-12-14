import type { NextConfig } from "next";

const STATIC_BASELINE_CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src 'self' https://maps.google.com https://www.google.com",
  "worker-src 'self' blob:",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
  outputFileTracingIncludes: {
    "/api/admin/repertory": [
      "./vitalis/data/runtime/unified-rep.json.gz",
      "./vitalis/data/runtime/boericke-mm.json.gz",
      "./vitalis/data/runtime/study-mm.json.gz",
      "./vitalis/data/runtime/classical-mm.json.gz",
      "./vitalis/data/runtime/philosophy-corpus.json.gz",
      "./vitalis/data/runtime/remedy-taxonomy.json.gz",
      "./vitalis/data/runtime/repertory-crossrefs.json.gz",
      "./vitalis/data/runtime/remedy-relations.json.gz",
      "./vitalis/data/runtime/clinical-synonyms.json.gz",
      "./vitalis/data/runtime/lexicon-seeds.json.gz",
    ],
    "/api/admin/clean-writing": [
      "./vitalis/data/runtime/lexicon-seeds.json.gz",
    ],
  },
  outputFileTracingExcludes: {
    "*": [
      "./vitalis/data/etl/**/*",
      "./vitalis/scripts/**/*",
      "./public/books/**/*",
      "./reference-books/**/*",
      "./testing/**/*",
    ],
  },
  images: {
    qualities: [75, 85, 90, 95, 100],
    dangerouslyAllowSVG: false,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: STATIC_BASELINE_CSP,
          },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, private",
          },
          {
            key: "Pragma",
            value: "no-cache",
          },
          {
            key: "Expires",
            value: "0",
          },
        ],
      },
      {
        source: "/api/admin/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, private",
          },
          {
            key: "Pragma",
            value: "no-cache",
          },
          {
            key: "Expires",
            value: "0",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
