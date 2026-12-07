export const locales = ["fr", "ht", "en"] as const;
export type Locale = (typeof locales)[number];

export const messages = {
  fr: { mission: "Sove Avni Timoun Yo", donate: "Faire un don", transparency: "Transparence et responsabilité" },
  ht: { mission: "Sove Avni Timoun Yo", donate: "Fè yon don", transparency: "Transparans ak responsabilite" },
  en: { mission: "Save Children’s Future", donate: "Make a donation", transparency: "Transparency and accountability" },
} satisfies Record<Locale, Record<string, string>>;
