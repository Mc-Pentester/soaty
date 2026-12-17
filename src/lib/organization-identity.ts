/** Public institutional identity displayed on official SOATY documents. */
export const ORGANIZATION_DOCUMENT_IDENTITY = {
  name: "SOATY",
  fullName: "Sove Avni Timoun Yo",
  logoPath: "/brand/soaty-logo.svg",
  website: process.env.NEXT_PUBLIC_SOATY_WEBSITE ?? "",
  email: process.env.NEXT_PUBLIC_SOATY_EMAIL ?? "",
  phone: process.env.NEXT_PUBLIC_SOATY_PHONE ?? "",
  address: process.env.NEXT_PUBLIC_SOATY_ADDRESS ?? "",
} as const;
