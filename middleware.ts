import { withAuth } from "next-auth/middleware";
import { resolveAuthSecret } from "@/lib/auth-secret";

export default withAuth({
  secret: resolveAuthSecret(),
});

export const config = {
  matcher: [
    "/",
    "/((?!login|api/auth|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|workbox|swe-worker|icon-).*)",
  ],
};
