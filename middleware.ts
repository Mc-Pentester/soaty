import { withAuth } from "next-auth/middleware";
import { isAdminWorkspaceRole, isPlatformRole } from "@/lib/route-access";

export default withAuth({
  pages: { signIn: "/connexion" },
  callbacks: {
    authorized: ({ req, token }) => {
      if (!token?.sub || !token.role) return false;

      const pathname = req.nextUrl.pathname;
      if (pathname === "/admin" || pathname.startsWith("/admin/")) {
        return isAdminWorkspaceRole(token.role);
      }
      if (
        pathname === "/superadmin" ||
        pathname.startsWith("/superadmin/") ||
        pathname === "/api/platform" ||
        pathname.startsWith("/api/platform/")
      ) {
        return isPlatformRole(token.role);
      }

      // Internal API handlers must still enforce their own database-backed permissions.
      return true;
    },
  },
});

export const config = {
  matcher: ["/admin/:path*", "/api/internal/:path*", "/superadmin/:path*", "/api/platform/:path*"],
};
