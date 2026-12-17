import { PDFPage, PDFFont, rgb } from "pdf-lib";

/** Official SOATY identity shared by every generated document. */
export const ORGANIZATION_DOCUMENT_IDENTITY = {
  name: "SOATY",
  fullName: "Sove Avni Timoun Yo",
  logoPath: "/brand/soaty-logo.svg",
  website: process.env.NEXT_PUBLIC_SOATY_WEBSITE ?? "",
  email: process.env.NEXT_PUBLIC_SOATY_EMAIL ?? "",
  phone: process.env.NEXT_PUBLIC_SOATY_PHONE ?? "",
  address: process.env.NEXT_PUBLIC_SOATY_ADDRESS ?? "",
} as const;

function safeText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, " ").slice(0, 110);
}

/** Draws the standard institutional header and returns the next content Y position. */
export function drawOrganizationPdfHeader(
  page: PDFPage,
  regular: PDFFont,
  bold: PDFFont,
  documentTitle: string,
) {
  const ink = rgb(0.08, 0.23, 0.35);
  const green = rgb(0.08, 0.48, 0.30);
  const muted = rgb(0.35, 0.42, 0.46);
  page.drawText(ORGANIZATION_DOCUMENT_IDENTITY.name, {
    x: 48, y: 790, size: 23, font: bold, color: green,
  });
  page.drawText(ORGANIZATION_DOCUMENT_IDENTITY.fullName, {
    x: 48, y: 770, size: 10, font: regular, color: ink,
  });
  const contact = [
    ORGANIZATION_DOCUMENT_IDENTITY.address,
    ORGANIZATION_DOCUMENT_IDENTITY.phone,
    ORGANIZATION_DOCUMENT_IDENTITY.email,
    ORGANIZATION_DOCUMENT_IDENTITY.website,
  ].filter(Boolean).join("  |  ");
  if (contact) page.drawText(safeText(contact), { x: 48, y: 751, size: 7, font: regular, color: muted });
  page.drawLine({ start: { x: 48, y: 738 }, end: { x: 547, y: 738 }, thickness: 1.5, color: green });
  page.drawText(safeText(documentTitle), { x: 48, y: 710, size: 14, font: bold, color: ink });
  return 682;
}
