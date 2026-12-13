import { describe, expect, it } from "vitest";
import { adminFormText } from "./admin-form-language";

describe("admin business form translations", () => {
  it("keeps French as the default source language", () => {
    expect(adminFormText("fr", "Créer un dossier familial")).toBe("Créer un dossier familial");
  });
  it("translates beneficiary consent and privacy copy to Haitian Creole", () => {
    expect(adminFormText("ht", "Le responsable légal confirme son consentement à l’enregistrement de ce dossier.")).toContain("Responsab legal la");
    expect(adminFormText("ht", "Les enfants sont identifiés par une référence interne. Aucun nom, date de naissance, photo ou diagnostic médical n’est collecté dans ce module.")).toContain("timoun yo");
  });
  it("translates program, assistance and impact form labels to English", () => {
    expect(adminFormText("en", "Créer un dossier familial")).toBe("Create a family record");
    expect(adminFormText("en", "Enregistrer la distribution")).toBe("Save distribution");
    expect(adminFormText("en", "Valeur initiale")).toBe("Baseline value");
  });
  it("translates fundraising, donor and budget workflows in both additional languages", () => {
    expect(adminFormText("ht", "Campagnes de collecte")).toBe("Kanpay pou ranmase lajan");
    expect(adminFormText("en", "Gestion des donateurs")).toBe("Donor management");
    expect(adminFormText("ht", "Créer une enveloppe budgétaire")).toBe("Kreye yon anvlòp bidjè");
    expect(adminFormText("en", "Montant prévu")).toBe("Planned amount");
  });
  it("translates all remaining operational module headings", () => {
    expect(adminFormText("ht", "Gestion des dons")).toBe("Jesyon don yo");
    expect(adminFormText("en", "Registre des dépenses")).toBe("Expense register");
    expect(adminFormText("ht", "Approbation des dépenses")).toBe("Apwobasyon depans yo");
    expect(adminFormText("en", "Rapports financiers et transparence")).toBe("Financial reports and transparency");
    expect(adminFormText("ht", "Rapprochement Tranzak")).toBe("Rekonsilyasyon Tranzak");
    expect(adminFormText("en", "Gestion des utilisateurs")).toBe("User management");
    expect(adminFormText("ht", "Affectations et paiements")).toBe("Afektasyon ak peman");
    expect(adminFormText("en", "Contrôles physiques de trésorerie")).toBe("Physical treasury checks");
    expect(adminFormText("ht", "Rapprochement bancaire")).toBe("Rekonsilyasyon labank");
  });
  it("translates campaign project planning fields and reports", () => {
    expect(adminFormText("ht", "Besoins du projet (un par ligne)")).toContain("Bezwen");
    expect(adminFormText("en", "Objectifs du projet (un par ligne)")).toContain("Project objectives");
    expect(adminFormText("en", "Rapport financier")).toBe("Financial report");
  });
  it("falls back to French for untranslated copy", () => {
    expect(adminFormText("en", "Texte non catalogué")).toBe("Texte non catalogué");
  });
  it("localizes expense approval feedback and operational controls in all supported languages", () => {
    expect(adminFormText("ht", "Approuver")).toBe("Apwouve");
    expect(adminFormText("en", "Traitement…")).toBe("Processing…");
    expect(adminFormText("ht", "Cette demande a déjà été traitée.")).toBe("Demann sa a deja trete.");
    expect(adminFormText("en", "Aucune dépense en attente d’approbation.")).toBe("No expenses awaiting approval.");
    expect(adminFormText("en", "Accès réservé aux administrateurs et trésoriers.")).toContain("administrators");
  });
});
