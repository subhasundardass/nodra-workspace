import type { jsPDF } from "jspdf";

function fitText(pdf: jsPDF, value: string, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  if (pdf.getTextWidth(value) <= maxWidth) return value;

  const suffix = "…";
  let text = value;
  while (text.length > 0 && pdf.getTextWidth(text + suffix) > maxWidth) {
    text = text.slice(0, -1);
  }
  return text ? text + suffix : "";
}

export function addPdfFooter(
  pdf: jsPDF,
  pageNumber: number,
  footerText?: string,
  totalPages?: number,
): void {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(100, 100, 100);

  const pageLabel = totalPages
    ? `Page ${pageNumber} of ${totalPages}`
    : `Page ${pageNumber}`;
  const rightEdge = pageWidth - 14;
  const pageLabelWidth = pdf.getTextWidth(pageLabel);
  const gap = 6;

  if (footerText) {
    const availableWidth = rightEdge - 14 - pageLabelWidth - gap;
    pdf.text(fitText(pdf, footerText, availableWidth), 14, pageHeight - 8);
  }

  pdf.text(pageLabel, rightEdge, pageHeight - 8, {
    align: "right",
  });
}
