import type { UiLanguage } from "./ui-language";

type WorkspaceCopy = {
  navigation: string; signOut: string; eyebrow: string; greeting: string;
  dashboardIntro: string; siteLink: string; sectionsTitle: string; sectionsIntro: string;
  accessibleSpaces: string; openSpace: string;
  groups: Record<string, string>; modules: Record<string, string>; descriptions: Record<string, string>;
};

const COPY: Record<UiLanguage, WorkspaceCopy> = {
  fr: {
    navigation: "Navigation de l’administration", signOut: "Déconnexion", eyebrow: "Espace de travail SOATY",
    greeting: "Bonjour", dashboardIntro: "Retrouvez ici les outils disponibles pour votre rôle. Les accès sont contrôlés individuellement par le serveur.",
    siteLink: "Voir le site public", sectionsTitle: "Vos espaces de travail",
    sectionsIntro: "Choisissez un espace pour poursuivre vos tâches. Les informations financières restent séparées par devise et selon vos autorisations.",
    accessibleSpaces: "espaces accessibles", openSpace: "Ouvrir l’espace",
    groups: { Pilotage: "Pilotage", Collecte: "Collecte", Finances: "Finances", Programmes: "Programmes", Administration: "Administration" },
    modules: {}, descriptions: {},
  },
  ht: {
    navigation: "Navigasyon administrasyon an", signOut: "Dekonekte", eyebrow: "Espas travay SOATY",
    greeting: "Bonjou", dashboardIntro: "Men zouti ki disponib pou w selon wòl ou. Sèvè a verifye chak aksè apa.",
    siteLink: "Gade sit piblik la", sectionsTitle: "Espas travay ou yo",
    sectionsIntro: "Chwazi yon espas pou kontinye travay ou. Enfòmasyon finansye yo rete separe selon lajan ak otorizasyon ou.",
    accessibleSpaces: "espas ki disponib", openSpace: "Louvri espas la",
    groups: { Pilotage: "Jesyon", Collecte: "Koleksyon", Finances: "Finans", Programmes: "Pwogram", Administration: "Administrasyon" },
    modules: {
      "/admin": "Apèsi jeneral", "/admin/campagnes": "Kanpay", "/admin/donateurs": "Donatè", "/admin/intentions": "Demann kontribisyon",
      "/admin/dons": "Rejis don yo", "/admin/engagements-recurrents": "Angajman regilye", "/admin/parrainages": "Parennaj endividyèl", "/admin/depenses": "Rejis depans",
      "/admin/approbation-depenses": "Apwobasyon depans", "/admin/budgets": "Bidjè", "/admin/tresorerie": "Trezò",
      "/admin/tresorerie/controles-physiques": "Kontwòl fizik", "/admin/tresorerie/affectations": "Afektasyon ak peman",
      "/admin/tresorerie/rapprochement-bancaire": "Rekonsilyasyon labank", "/admin/rapprochement": "Rekonsilyasyon Tranzak",
      "/admin/remboursements": "Swivi ranbousman", "/admin/rapports": "Rapò", "/admin/beneficiaires": "Benefisyè", "/admin/programmes-humanitaires": "Pwogram imanitè",
      "/admin/aides": "Èd distribye", "/admin/impact": "Enpak", "/admin/utilisateurs": "Ekip ak otorizasyon",
    },
    descriptions: {
      "/admin/campagnes": "Prepare kanpay yo, objektif yo ak piblikasyon yo.", "/admin/donateurs": "Gade dosye donatè yo epi fè swivi ki otorize.",
      "/admin/intentions": "Swiv demann kontribisyon ki soti nan pòtay piblik la.", "/admin/dons": "Gade don yo ak estati validasyon yo.",
      "/admin/engagements-recurrents": "Swiv angajman regilye yo ak demann chanjman yo.", "/admin/parrainages": "Mare angajman ak don parennaj yo ak timoun ki deja nan rejis la, an prive.", "/admin/depenses": "Gade epi trete depans selon otorizasyon ou.",
      "/admin/approbation-depenses": "Egzamine depans ki bezwen apwobasyon ou.", "/admin/budgets": "Gade bidjè ak anvlòp pwojè yo.",
      "/admin/tresorerie": "Gade balans ak mouvman trezò yo.", "/admin/tresorerie/controles-physiques": "Anrejistre kontaj kès epi trete diferans yo.",
      "/admin/tresorerie/affectations": "Jere afektasyon ak peman ki otorize yo.", "/admin/tresorerie/rapprochement-bancaire": "Swiv relve ak rekonsilyasyon labank yo.",
      "/admin/rapprochement": "Verifye tranzaksyon founisè peman an.", "/admin/remboursements": "Trete epi dokimante ranbousman peman an doub.", "/admin/rapports": "Gade rapò ki disponib pou wòl ou.",
      "/admin/beneficiaires": "Gade dosye ak enfòmasyon ki otorize yo.", "/admin/programmes-humanitaires": "Swiv pwogram ak aktivite yo.",
      "/admin/aides": "Gade swivi èd yo bay.", "/admin/impact": "Gade endikatè ak rezilta aksyon yo.",
      "/admin/utilisateurs": "Jere kont ak wòl ekip la.",
    },
  },
  en: {
    navigation: "Administration navigation", signOut: "Sign out", eyebrow: "SOATY workspace",
    greeting: "Hello", dashboardIntro: "Find the tools available for your role here. Access is checked individually by the server.",
    siteLink: "View public site", sectionsTitle: "Your workspaces",
    sectionsIntro: "Choose a workspace to continue your tasks. Financial information remains separated by currency and according to your permissions.",
    accessibleSpaces: "accessible workspaces", openSpace: "Open workspace",
    groups: { Pilotage: "Overview", Collecte: "Fundraising", Finances: "Finance", Programmes: "Programs", Administration: "Administration" },
    modules: {
      "/admin": "Overview", "/admin/campagnes": "Campaigns", "/admin/donateurs": "Donors", "/admin/intentions": "Contribution requests",
      "/admin/dons": "Donation register", "/admin/engagements-recurrents": "Recurring commitments", "/admin/parrainages": "Individual sponsorships", "/admin/depenses": "Expense register",
      "/admin/approbation-depenses": "Expense approvals", "/admin/budgets": "Budgets", "/admin/tresorerie": "Treasury",
      "/admin/tresorerie/controles-physiques": "Physical cash checks", "/admin/tresorerie/affectations": "Allocations and payments",
      "/admin/tresorerie/rapprochement-bancaire": "Bank reconciliation", "/admin/rapprochement": "Tranzak reconciliation", "/admin/remboursements": "Refund tracking",
      "/admin/rapports": "Reports", "/admin/beneficiaires": "Beneficiaries", "/admin/programmes-humanitaires": "Humanitarian programs",
      "/admin/aides": "Distributed assistance", "/admin/impact": "Impact", "/admin/utilisateurs": "Team and permissions",
    },
    descriptions: {
      "/admin/campagnes": "Prepare campaigns, their targets and publication.", "/admin/donateurs": "Review donor records and perform authorized follow-up.",
      "/admin/intentions": "Track contribution requests submitted through the public portal.", "/admin/dons": "Review donations and their validation status.",
      "/admin/engagements-recurrents": "Track recurring commitments and change requests.", "/admin/parrainages": "Assign individual sponsorship commitments to existing beneficiaries and track confirmed contributions.", "/admin/depenses": "Review and process expenses according to your permissions.",
      "/admin/approbation-depenses": "Review expenses awaiting your approval.", "/admin/budgets": "Review project budgets and allocations.",
      "/admin/tresorerie": "Review treasury balances and movements.", "/admin/tresorerie/controles-physiques": "Record cash counts and resolve discrepancies.",
      "/admin/tresorerie/affectations": "Manage authorized allocations and payments.", "/admin/tresorerie/rapprochement-bancaire": "Track bank statements and reconciliation.",
      "/admin/rapprochement": "Review payment provider transactions.", "/admin/remboursements": "Process and document refunds for duplicate payments.", "/admin/rapports": "Review reports available to your role.",
      "/admin/beneficiaires": "Review authorized beneficiary records.", "/admin/programmes-humanitaires": "Track programs and activities.",
      "/admin/aides": "Review assistance distribution tracking.", "/admin/impact": "Review program indicators and outcomes.",
      "/admin/utilisateurs": "Manage team accounts and roles.",
    },
  },
};

export function getAdminWorkspaceCopy(language: UiLanguage): WorkspaceCopy {
  return COPY[language];
}

export function getAdminModuleLabel(href: string, language: UiLanguage, fallback: string): string {
  return COPY[language].modules[href] ?? fallback;
}

export function getAdminModuleDescription(href: string, language: UiLanguage, fallback: string): string {
  return COPY[language].descriptions[href] ?? fallback;
}
