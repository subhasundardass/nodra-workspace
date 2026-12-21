import type { jsPDF } from "jspdf";
import { formatPdfValue } from "./pdf-formatters";
import type { PdfInfoItem, PdfSummaryItem } from "./types";
import type { PdfLayoutContext } from "./pdf-layout";

const LABEL: [number, number, number] = [105, 105, 105];
const VALUE: [number, number, number] = [25, 25, 25];

export function addPdfFilters(pdf: jsPDF, filters: PdfInfoItem[], layout: PdfLayoutContext): void {
  const items = filters.filter((item) => item.value !== null && item.value !== undefined && item.value !== "");
  if (!items.length) return;

  const columns = 2;
  const rowHeight = 9;
  const rows = Math.ceil(items.length / columns);
  layout.ensureSpace(rows * rowHeight + 5);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);

  items.forEach((item, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = layout.margins.left + col * (layout.getAvailableWidth() / columns);
    const y = layout.cursor.y + row * rowHeight;
    pdf.setTextColor(...LABEL);
    pdf.text(`${item.label}:`, x, y);
    pdf.setTextColor(...VALUE);
    pdf.text(formatPdfValue(item.value), x + 22, y);
  });

  layout.cursor.y += rows * rowHeight + 5;
}

export function addPdfSummary(pdf: jsPDF, summary: PdfSummaryItem[], layout: PdfLayoutContext): void {
  if (!summary.length) return;

  const gap = 4;
  const width = (layout.getAvailableWidth() - gap * (summary.length - 1)) / summary.length;
  const height = 17;
  layout.ensureSpace(height + 5);

  summary.forEach((item, index) => {
    const x = layout.margins.left + index * (width + gap);
    const y = layout.cursor.y;
    pdf.setDrawColor(215, 215, 215);
    pdf.setFillColor(250, 250, 250);
    pdf.roundedRect(x, y, width, height, 1, 1, "FD");
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(...LABEL);
    pdf.text(item.label, x + 3, y + 5);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(...VALUE);
    pdf.text(item.format ? item.format(item.value) : formatPdfValue(item.value), x + 3, y + 12);
  });

  layout.cursor.y += height + 5;
}
