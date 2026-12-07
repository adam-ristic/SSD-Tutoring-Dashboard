import type { NextConfig } from "next";

// Supabase Storage hostname (e.g. xxxx.supabase.co)
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
const supabaseHostname =
  supabaseUrl && /^https?:\/\//i.test(supabaseUrl)
    ? new URL(supabaseUrl).hostname
    : '';

/**
 * Headers sent on every response, including static files. The
 * Content-Security-Policy is set per request in src/proxy.ts because it
 * carries a nonce.
 */
const securityHeaders = [
  // Clickjacking: the app may not be framed by any site (also frame-ancestors in the CSP).
  { key: 'X-Frame-Options', value: 'DENY' },
  // Stop browsers guessing a different content type than the one declared.
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

const nextConfig: NextConfig = {
  // Do not advertise the framework (SCA-5).
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'cdn.shopify.com', pathname: '/**' },
      ...(supabaseHostname
        ? [{ protocol: 'https' as const, hostname: supabaseHostname, pathname: '/**' }]
        : []),
    ],
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
