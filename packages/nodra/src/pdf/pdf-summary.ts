import type { jsPDF } from "jspdf";
import { formatPdfValue } from "./pdf-formatters";
import type { PdfInfoItem, PdfSummaryItem } from "./types";
import type { PdfLayoutContext } from "./pdf-layout";

const LABEL: [number, number, number] = [105, 105, 105];
const VALUE: [number, number, number] = [25, 25, 25];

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

export function addPdfFilters(
  pdf: jsPDF,
  filters: PdfInfoItem[],
  layout: PdfLayoutContext,
): void {
  const items = filters.filter(
    (item) =>
      item.value !== null && item.value !== undefined && item.value !== "",
  );
  if (!items.length) return;

  const columns = 2;
  const rowHeight = 9;
  const rows = Math.ceil(items.length / columns);
  const columnWidth = layout.getAvailableWidth() / columns;
  layout.ensureSpace(rows * rowHeight + 5);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);

  items.forEach((item, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = layout.margins.left + col * columnWidth;
    const y = layout.cursor.y + row * rowHeight;
    const labelWidth = Math.min(columnWidth * 0.38, pdf.getTextWidth(`${item.label}:`) + 2);
    const valueWidth = columnWidth - labelWidth - 3;

    pdf.setTextColor(...LABEL);
    pdf.text(fitText(pdf, `${item.label}:`, labelWidth), x, y);
    pdf.setTextColor(...VALUE);
    pdf.text(
      fitText(pdf, formatPdfValue(item.value), valueWidth),
      x + labelWidth + 3,
      y,
    );
  });

  layout.cursor.y += rows * rowHeight + 5;
}

export function addPdfSummary(
  pdf: jsPDF,
  summary: PdfSummaryItem[],
  layout: PdfLayoutContext,
): void {
  if (!summary.length) return;

  const gap = 4;
  const width =
    (layout.getAvailableWidth() - gap * (summary.length - 1)) / summary.length;
  const height = 17;
  layout.ensureSpace(height + 5);

  summary.forEach((item, index) => {
    const x = layout.margins.left + index * (width + gap);
    const y = layout.cursor.y;
    const textWidth = Math.max(0, width - 6);
    pdf.setDrawColor(215, 215, 215);
    pdf.setFillColor(250, 250, 250);
    pdf.roundedRect(x, y, width, height, 1, 1, "FD");
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(...LABEL);
    pdf.text(fitText(pdf, item.label, textWidth), x + 3, y + 5);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(...VALUE);
    const value = item.format
      ? item.format(item.value)
      : formatPdfValue(item.value);
    pdf.text(fitText(pdf, value, textWidth), x + 3, y + 12);
  });

  layout.cursor.y += height + 5;
}
