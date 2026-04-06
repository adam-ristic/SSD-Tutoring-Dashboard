interface DevIdentityBannerProps {
  wpUserIdOverride: number | undefined;
  ameliaIdResolved?: number;
  isHydrated: boolean;
  hasStudent: boolean;
  isDev?: boolean;
}

export default function DevIdentityBanner({
  wpUserIdOverride,
  ameliaIdResolved,
  isHydrated,
  hasStudent,
  isDev = false,
}: DevIdentityBannerProps) {
  if (isDev && wpUserIdOverride != null) {
    return (
      <p className="mb-4 text-sm text-letters/70">
        Viewing as: WP User #{wpUserIdOverride}
        {ameliaIdResolved != null ? ` (amelia_id: ${ameliaIdResolved})` : ''}
      </p>
    );
  }
  if (isHydrated && !hasStudent) {
    return (
      <p className="mb-4 text-sm text-letters/70">
        Select a student (WP User ID) in the header (dev) or sign in to see your sessions.
      </p>
    );
  }
  return null;
}
