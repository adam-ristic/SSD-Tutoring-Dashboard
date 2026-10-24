import type { NextConfig } from "next";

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
      ...(supabaseHostname
        ? [{ protocol: 'https' as const, hostname: supabaseHostname, pathname: '/**' }]
        : []),
    ],
  },
};

export default nextConfig;
