import autoTable from "jspdf-autotable";
import { createPDF } from "nodra/pdf";
import type { PdfDocument } from "nodra/pdf";
import { addPdfHeader } from "@/lib/pdf/pdf-header";
import { formatDate } from "@/lib/format";

export type DailyLiquorReportRow = {
  name: string; factory: string; invoice: string; mark: string; grade: string;
  bags: number; kgs: number; arrival_date: string; app_inf_liq: string;
  tf: string; remarks: string; gl_expected_rate: string; manager_liquor_report: string;
};
type Options = { rows: DailyLiquorReportRow[]; date: string; factory: string };
const MARGIN = 2;

const formatText = (value: unknown) => {
  const text = String(value ?? "").trim();
  return text || "-";
};

const formatNumeric = (value: unknown) => {
  if (value === null || value === undefined || value === "") return "-";
  const number = Number(value);
  if (!Number.isFinite(number)) return "-";
  return number.toLocaleString("en-IN", { maximumFractionDigits: 2 });
};

export function generateDailyLiquorReportPdf({ rows, date, factory }: Options) {
  const pdf = createPDF({ orientation: "landscape", format: "a4", render: (document: PdfDocument) => {
    const pageWidth = document.internal.pageSize.getWidth();
    const pageHeight = document.internal.pageSize.getHeight();
    const title = factory && factory !== "All" ? `DAILY LIQUOR REPORT : ${factory.toUpperCase()}` : "DAILY LIQUOR REPORT";
    const headerY = addPdfHeader(document, { title, documentDate: formatDate(date) || date });
    const spacerRows = new Set<number>();
    let previousMark = "";
    const body: (string | number)[][] = [];
    rows.forEach((row) => {
      const mark = String(row.mark ?? "").trim().toLocaleLowerCase();
      if (body.length > 0 && mark !== previousMark) {
        spacerRows.add(body.length);
        body.push(Array(11).fill(""));
      }
      body.push([
        formatText(row.invoice),
        formatText(row.mark).toUpperCase(),
        formatText(row.grade),
        formatNumeric(row.bags),
        formatNumeric(row.kgs),
        formatText(formatDate(row.arrival_date)),
        formatText(row.app_inf_liq),
        formatText(row.tf),
        formatText(row.remarks),
        formatText(row.gl_expected_rate),
        formatText(row.manager_liquor_report),
      ]);
      previousMark = mark;
    });
    autoTable(document, {
      startY: headerY + 1, margin: { left: MARGIN, right: MARGIN, top: 4, bottom: 9 },
      head: [["LOT NO. (INVOICE)","MARK","GRADE","BAGS","KGS","ARRIVAL DATE","APP/INF/LIQ","T/F","REMARKS","GL EXPECTED RATE","MANAGER'S LIQUOR REPORT"]],
      body, theme: "grid",
      styles: { font: "helvetica", fontSize: 6.2, cellPadding: 1.1, textColor: [0,0,0], fillColor: [255,255,255], lineColor: [0,0,0], lineWidth: 0.25, overflow: "linebreak", valign: "middle" },
      headStyles: { fillColor: [235,235,235], textColor: [0,0,0], fontStyle: "bold", fontSize: 6, halign: "center", lineColor: [0,0,0], lineWidth: 0.3 },
      columnStyles: {
        0:{cellWidth:20},1:{cellWidth:36,fontStyle:"bold",halign:"center"},2:{cellWidth:13,halign:"center"},
        3:{cellWidth:10,halign:"center"},4:{cellWidth:13,halign:"center"},
        5:{cellWidth:18},6:{cellWidth:60,halign:"center"},7:{cellWidth:14},
        8:{cellWidth:30},9:{cellWidth:20},10:{cellWidth:52}
      },
      didParseCell: (data) => {
        if (data.section === "body" && spacerRows.has(data.row.index)) {
          data.cell.styles.minCellHeight = 2.5;
          data.cell.styles.cellPadding = 0;
          data.cell.styles.lineWidth = 0.25;
          data.cell.styles.lineColor = [0,0,0];
          data.cell.styles.fillColor = [255,255,255];
        }
        if (data.section === "body" && data.column.index === 1) data.cell.styles.fontStyle = "bold";
      },
      showHead: "everyPage", rowPageBreak: "avoid",
    });
    const totalPages = document.getNumberOfPages();
    for (let page = 1; page <= totalPages; page++) {
      document.setPage(page); document.setFont("helvetica","normal"); document.setFontSize(7); document.setTextColor(100,100,100);
      document.text("FOR OFFICE USE ONLY", MARGIN, pageHeight - 4);
      document.text(`Page ${page} of ${totalPages}`, pageWidth - MARGIN, pageHeight - 4, { align: "right" });
    }
  }});
  pdf.save("Daily-Liquor-Report.pdf");
  return pdf;
}
