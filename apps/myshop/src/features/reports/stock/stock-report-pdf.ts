import autoTable from "jspdf-autotable";

import { createPDF } from "nodra/pdf";
import type { PdfDocument } from "nodra/pdf";

import { addPdfHeader } from "@/lib/pdf/pdf-header";

const FOOTER_NOTE = "For Office Use Only";
const FOOTER_COLOR: [number, number, number] = [100, 100, 100];
const PAGE_MARGIN = 1;

export type StockReportPdfRow = {
  name: string;
  lot_id: string;
  lot_no: string;
  original_brand: string;
  final_brand: string;
  grade: string;
  bags: number;
  net_kg_per_bag: number;
  total_kgs: number;
  arrival_date: string;
  liq_test: string;
  tf: string;
  remarks: string;
};

type StockReportPdfOptions = {
  rows: StockReportPdfRow[];
  locationType: "Factory" | "Warehouse";
  location: string;
  fromDate?: string;
  toDate?: string;
};

function formatPdfDate(date?: string): string {
  if (!date) return "";

  const parts = date.split("-");

  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  return date;
}

function renderStockReportPdf(
  pdf: PdfDocument,
  rows: StockReportPdfRow[],
  locationType: "Factory" | "Warehouse",
  location: string,
  fromDate?: string,
  toDate?: string,
) {
  // Main PDF header.
  const headerBottom = addPdfHeader(pdf, {
    title: `STOCK REPORT : ${location || "ALL"}`,
    documentNo: "",
    documentDate: "",
  });

  const startY = headerBottom + 0;

  // Date range.
  const dateRange =
    fromDate && toDate
      ? fromDate === toDate
        ? formatPdfDate(fromDate)
        : `${formatPdfDate(fromDate)} - ${formatPdfDate(toDate)}`
      : formatPdfDate(fromDate || toDate);

  const pageWidth = pdf.internal.pageSize.getWidth();

  // Date aligned to the right.
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);

  pdf.text(`Date: ${dateRange || "-"}`, pageWidth - PAGE_MARGIN, startY + 3, {
    align: "right",
  });

  // Calculate totals.
  const totalBags = rows.reduce((sum, row) => sum + Number(row.bags || 0), 0);

  const totalKgs = rows.reduce(
    (sum, row) => sum + Number(row.total_kgs || 0),
    0,
  );

  // Stock report table.
  autoTable(pdf, {
    startY: startY + 6,

    margin: {
      left: 0.5,
      right: 0.5,
      top: 3,
      bottom: 3,
    },

    head: [
      [
        "Lot ID",
        "LOT No",
        "Brand",
        "Final Brand",
        "Grade",
        "Bags",
        "Kgs",
        "Total Kgs",
        "Arrival Date",
        "Test (APP/INV)",
        "Test",
        "Lot Remarks",
        "Old Bid Recv",
      ],
    ],

    body: rows.map((row) => [
      row.lot_id,
      row.lot_no,
      row.original_brand,
      row.final_brand,
      row.grade,
      Number(row.bags || 0).toLocaleString("en-IN"),
      Number(row.net_kg_per_bag || 0).toFixed(2),
      Number(row.total_kgs || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      row.arrival_date,
      row.liq_test,
      row.tf,
      row.remarks,
      "",
    ]),

    foot: [
      [
        "",
        "",
        "",
        "",
        "Total",
        totalBags.toLocaleString("en-IN"),
        "",
        totalKgs.toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
        "",
        "",
        "",
        "",
        "",
      ],
    ],

    showFoot: "lastPage",

    styles: {
      font: "helvetica",
      fontSize: 6.0,
      fontStyle: "bold",
      textColor: [0, 0, 0],
      fillColor: [255, 255, 255],
      lineColor: [130, 130, 130],
      lineWidth: 0.15,
      cellPadding: 0.6,
      overflow: "linebreak",
      valign: "middle",
      minCellHeight: 0,
    },

    headStyles: {
      halign: "center",
      fontSize: 5.5,
      fontStyle: "bold",
      textColor: [0, 0, 0],
      fillColor: [235, 235, 235],
      lineColor: [110, 110, 110],
      lineWidth: 0.2,
      cellPadding: 0.6,
    },

    footStyles: {
      fontSize: 5.5,
      fontStyle: "bold",
      textColor: [0, 0, 0],
      fillColor: [245, 245, 245],
      lineColor: [110, 110, 110],
      lineWidth: 0.2,
      cellPadding: 0.6,
    },

    columnStyles: {
      0: { cellWidth: 12, halign: "center" }, // Lot ID
      1: { cellWidth: 10 }, // LOT No
      2: { cellWidth: 25, halign: "center" }, // Brand
      3: { cellWidth: 25, halign: "center" }, // Final Brand
      4: { cellWidth: 10, halign: "center" }, // Grade
      5: { cellWidth: 8, halign: "right" }, // Bags
      6: { cellWidth: 8, halign: "right" }, // Kgs
      7: { cellWidth: 12, halign: "right" }, // Total Kgs
      8: { cellWidth: 14 }, // Arrival Date
      9: { cellWidth: 21 }, // Test (APP/INV)
      10: { cellWidth: 19 }, // Test
      11: { cellWidth: 21 }, // Remarks
      12: { cellWidth: 13 }, // old Bid
    },

    rowPageBreak: "avoid",
    showHead: "everyPage",
    theme: "grid",
  });

  // Footer: office-use note on the left and page number on the right.
  const totalPages = pdf.getNumberOfPages();
  const pageHeight = pdf.internal.pageSize.getHeight();

  for (let page = 1; page <= totalPages; page++) {
    pdf.setPage(page);

    const footerY = pageHeight - 3;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(6);
    pdf.setTextColor(...FOOTER_COLOR);

    pdf.text(FOOTER_NOTE, PAGE_MARGIN, footerY);

    pdf.text(
      `Page ${page} of ${totalPages}`,
      pageWidth - PAGE_MARGIN,
      footerY,
      { align: "right" },
    );
  }

  // Restore default text color.
  pdf.setTextColor(0, 0, 0);
}

export function generateStockReportPdf({
  rows,
  locationType,
  location,
  fromDate,
  toDate,
}: StockReportPdfOptions): void {
  const pdf = createPDF({
    orientation: "portrait",
    format: "a4",
    render: (document: PdfDocument) => {
      renderStockReportPdf(
        document,
        rows,
        locationType,
        location,
        fromDate,
        toDate,
      );
    },
  });

  pdf.save("Stock-Report.pdf");
}
