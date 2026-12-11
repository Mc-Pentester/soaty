import { withAuth } from "next-auth/middleware";

export default withAuth({
  pages: { signIn: "/connexion" },
  callbacks: {
    authorized: ({ token }) => Boolean(token?.sub && token.role),
  },
});

export const config = {
  matcher: ["/admin/:path*", "/api/internal/:path*", "/superadmin/:path*", "/api/platform/:path*"],
};
