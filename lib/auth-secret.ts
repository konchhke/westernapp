/**
 * NextAuth requires a non-empty `secret` in production or auth routes return 500
 * ("problem with the server configuration"). Vercel must set NEXTAUTH_SECRET for
 * real deployments; this fallback only keeps preview/demo deploys bootable.
 */
const DEMO_FALLBACK =
  "school-desk-demo-only-set-NEXTAUTH_SECRET-in-vercel-for-production-security";

export function resolveAuthSecret(): string {
  return (
    process.env.NEXTAUTH_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    (process.env.NODE_ENV === "production" ? DEMO_FALLBACK : "dev-local-nextauth-secret-not-for-production")
  );
}
