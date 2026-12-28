import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";

export default async function EspacePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/connexion");
  if (session.user.role === "PARTNER") redirect("/espace-partenaire");
  redirect(session.user.role === "MEMBER" ? "/compte" : "/admin");
}
