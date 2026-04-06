import type { NextConfig } from "next";

const wpEndpoint = process.env.WP_ENDPOINT?.trim().replace(/\/$/, '') ?? '';
const wpHostname =
  wpEndpoint && /^https?:\/\//i.test(wpEndpoint)
    ? new URL(wpEndpoint).hostname
    : wpEndpoint || '';

// Supabase Storage hostname (e.g. xxxx.supabase.co)
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
const supabaseHostname =
  supabaseUrl && /^https?:\/\//i.test(supabaseUrl)
    ? new URL(supabaseUrl).hostname
    : '';

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'cdn.shopify.com', pathname: '/**' },
      { protocol: 'https', hostname: 'api.dicebear.com', pathname: '/**' },
      ...(wpHostname
        ? [{ protocol: 'https' as const, hostname: wpHostname, pathname: '/**' }]
        : []),
      ...(supabaseHostname
        ? [{ protocol: 'https' as const, hostname: supabaseHostname, pathname: '/**' }]
        : []),
    ],
  },
};

export default nextConfig;
