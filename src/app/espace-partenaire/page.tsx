import { redirect } from "next/navigation";
import { AuthorizationError } from "@/lib/authorization";
import { requirePartnerSpaceAccess, PARTNER_DOCUMENT_MANAGER_ROLES } from "@/lib/partner-access";
import PartnerSpaceClient from "./partner-space-client";
import PartnerInvitationManager from "./partner-invitation-manager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Espace partenaire | SOATY", robots: { index: false, follow: false } };

export default async function EspacePartenairePage() {
  try {
    const actor = await requirePartnerSpaceAccess();
    const canManage = (PARTNER_DOCUMENT_MANAGER_ROLES as readonly string[]).includes(actor.role);
    return <><PartnerSpaceClient canManage={canManage} />{actor.role === "ADMIN" ? <PartnerInvitationManager /> : null}</>;
  } catch (error) {
    if (error instanceof AuthorizationError) redirect("/connexion");
    throw error;
  }
}
