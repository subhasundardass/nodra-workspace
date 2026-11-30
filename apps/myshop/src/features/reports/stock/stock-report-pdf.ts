import autoTable from "jspdf-autotable";

import { createPDF } from "nodra/pdf";
import type { PdfDocument } from "nodra/pdf";

import { addPdfHeader } from "@/lib/pdf/pdf-header";

export type StockReportPdfRow = {
  lot_no: string;
  factory: string;
  warehouse: string;
  brand: string;
  grade: string;
  bags: number;
  net_kg_per_bag: number;
  total_kgs: number;
};

type StockReportPdfOptions = {
  rows: StockReportPdfRow[];
  locationType: "Factory" | "Warehouse";
  location: string;
};

function renderStockReportPdf(
  pdf: PdfDocument,
  rows: StockReportPdfRow[],
  locationType: "Factory" | "Warehouse",
  location: string,
) {
  const headerBottom = addPdfHeader(pdf, {
    title: "STOCK REPORT",
    documentNo: "STOCK REPORT",
    documentDate: "",
  });

  const startY = headerBottom + 8;

  pdf.setFontSize(9);
  pdf.text(`${locationType}: ${location}`, 14, startY);
  pdf.text(`Total Records: ${rows.length}`, 14, startY + 7);

  const totalBags = rows.reduce((sum, row) => sum + Number(row.bags || 0), 0);

  const totalKgs = rows.reduce(
    (sum, row) => sum + Number(row.total_kgs || 0),
    0,
  );

  autoTable(pdf, {
    startY: startY + 13,
    head: [
      [
        "Lot No",
        "Factory",
        "Warehouse",
        "Brand",
        "Grade",
        "Bags",
        "Kg/Bag",
        "Total Kgs",
      ],
    ],
    body: rows.map((row) => [
      row.lot_no,
      row.factory,
      row.warehouse,
      row.brand,
      row.grade,
      row.bags.toLocaleString("en-IN"),
      row.net_kg_per_bag.toFixed(2),
      row.total_kgs.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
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
      ],
    ],
    showFoot: "lastPage",
    styles: {
      fontSize: 8,
      cellPadding: 2,
    },
    headStyles: {
      fontStyle: "bold",
    },
    footStyles: {
      fontStyle: "bold",
    },
    columnStyles: {
      5: { halign: "right" },
      6: { halign: "right" },
      7: { halign: "right" },
    },
  });
}

export function generateStockReportPdf({
  rows,
  locationType,
  location,
}: StockReportPdfOptions): void {
  const pdf = createPDF({
    orientation: "landscape",
    format: "a4",
    render: (document: PdfDocument) => {
      renderStockReportPdf(document, rows, locationType, location);
    },
  });

  pdf.save("Stock-Report.pdf");
}
