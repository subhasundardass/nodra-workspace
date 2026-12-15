import autoTable from "jspdf-autotable";

import { createPDF } from "nodra/pdf";
import type { PdfDocument } from "nodra/pdf";

import { addPdfHeader } from "@/lib/pdf/pdf-header";

const FOOTER_NOTE = "For Office Use Only";
const FOOTER_COLOR: [number, number, number] = [100, 100, 100];
const PAGE_MARGIN = 2;

export type StockReportPdfRow = {
  name: string;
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
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  const headerBottom = addPdfHeader(pdf, {
    title: `STOCK REPORT : ${locationType.toUpperCase()} - ${location || "ALL"}`,
    documentNo: "",
    documentDate: "",
  });

  const startY = headerBottom + 1;

  const dateRange =
    fromDate && toDate
      ? fromDate === toDate
        ? formatPdfDate(fromDate)
        : `${formatPdfDate(fromDate)} - ${formatPdfDate(toDate)}`
      : formatPdfDate(fromDate || toDate);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);
  pdf.text(`Date: ${dateRange || "-"}`, pageWidth - PAGE_MARGIN, startY + 3, {
    align: "right",
  });

  const totalBags = rows.reduce((sum, row) => sum + Number(row.bags || 0), 0);

  const totalKgs = rows.reduce(
    (sum, row) => sum + Number(row.total_kgs || 0),
    0,
  );

  autoTable(pdf, {
    startY: startY + 6,

    margin: {
      left: PAGE_MARGIN,
      right: PAGE_MARGIN,
      top: 3,
      bottom: 5,
    },

    head: [
      [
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
        "Remarks",
        "Old Bid Recv",
      ],
    ],

    body: rows.map((row) => [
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
      fontSize: 6,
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
      0: { cellWidth: 9 }, // LOT No
      1: { cellWidth: 35 }, // Brand
      2: { cellWidth: 35 }, // Final Brand
      3: { cellWidth: 10 }, // Grade
      4: { cellWidth: 9, halign: "right" }, // Bags
      5: { cellWidth: 9, halign: "right" }, // Kgs
      6: { cellWidth: 13, halign: "right" }, // Total Kgs
      7: { cellWidth: 14 }, // Arrival Date
      8: { cellWidth: 25 }, // Test (APP/INV)
      9: { cellWidth: 17 }, // Test
      10: { cellWidth: 20 }, // Remarks
      11: { cellWidth: 10 }, // Old Bid Recv
    },

    didParseCell(data) {
      if (data.section === "foot" && [4, 6].includes(data.column.index)) {
        data.cell.styles.halign = "right";
      }
    },

    rowPageBreak: "avoid",
    showHead: "everyPage",
    theme: "grid",
  });

  const totalPages = pdf.getNumberOfPages();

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
