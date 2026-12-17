import { PDFPage, PDFFont, rgb } from "pdf-lib";

import { ORGANIZATION_DOCUMENT_IDENTITY } from "@/lib/organization-identity";

function safeText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, " ").slice(0, 110);
}

/** Draws the SOATY emblem as PDF vector artwork, crisp at any print resolution. */
function drawSoatyLogo(page: PDFPage) {
  const green = rgb(0.08, 0.61, 0.38);
  const blue = rgb(0.09, 0.47, 0.73);
  const gold = rgb(0.96, 0.65, 0.16);

  page.drawSvgPath("M 4 17 C 3 38 17 52 35 52 C 53 52 67 38 66 17", {
    x: 48, y: 748, scale: 0.62, borderColor: green, borderWidth: 3,
  });
  page.drawCircle({ x: 65, y: 721, size: 4.8, color: green });
  page.drawCircle({ x: 91, y: 721, size: 4.8, color: green });
  page.drawSvgPath("M 0 0 C 0 11 5 17 13 17 C 21 17 26 11 26 0", {
    x: 57, y: 715, scale: 0.72, color: green,
  });
  page.drawSvgPath("M 0 0 C 0 11 5 17 13 17 C 21 17 26 11 26 0", {
    x: 83, y: 715, scale: 0.72, color: green,
  });
  page.drawSvgPath("M 0 9 Q 19 0 38 10 Q 57 0 76 9 L 76 31 Q 57 23 38 34 Q 19 23 0 31 Z", {
    x: 48, y: 685, scale: 0.62, color: blue,
  });
  page.drawLine({ start: { x: 71.6, y: 691 }, end: { x: 71.6, y: 711 }, thickness: 1.4, color: rgb(1, 1, 1) });
  page.drawSvgPath("M 0 0 L 5 10 L 16 11 L 8 19 L 10 30 L 0 25 L -10 30 L -8 19 L -16 11 L -5 10 Z", {
    x: 72, y: 744, scale: 0.42, color: gold,
  });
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

  drawSoatyLogo(page);
  page.drawText(ORGANIZATION_DOCUMENT_IDENTITY.name, {
    x: 112, y: 790, size: 23, font: bold, color: green,
  });
  page.drawText(ORGANIZATION_DOCUMENT_IDENTITY.fullName, {
    x: 112, y: 770, size: 10, font: regular, color: ink,
  });
  const contact = [
    ORGANIZATION_DOCUMENT_IDENTITY.address,
    ORGANIZATION_DOCUMENT_IDENTITY.phone,
    ORGANIZATION_DOCUMENT_IDENTITY.email,
    ORGANIZATION_DOCUMENT_IDENTITY.website,
  ].filter(Boolean).join("  |  ");
  if (contact) page.drawText(safeText(contact), { x: 112, y: 751, size: 7, font: regular, color: muted });
  page.drawLine({ start: { x: 48, y: 738 }, end: { x: 547, y: 738 }, thickness: 1.5, color: green });
  page.drawText(safeText(documentTitle), { x: 48, y: 710, size: 14, font: bold, color: ink });
  return 682;
}
