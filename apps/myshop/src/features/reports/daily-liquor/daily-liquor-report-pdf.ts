import autoTable from "jspdf-autotable";
import { createPDF } from "nodra/pdf";
import type { PdfDocument } from "nodra/pdf";
import { addPdfHeader } from "@/lib/pdf/pdf-header";
import { formatDate } from "@/lib/format";

export type DailyLiquorReportRow = {
  name: string; factory: string; invoice: string; mark: string; grade: string;
  bags: number; kgs: number; arrival_date: string; appearance: string; infusion: string;
  liquor: string; tf: string; remarks: string; gl_expected_rate: string; manager_liquor_report: string;
};
type Options = { rows: DailyLiquorReportRow[]; date: string; factory: string };
const MARGIN = 2;
export function generateDailyLiquorReportPdf({ rows, date, factory }: Options) {
  const pdf = createPDF({ orientation: "landscape", format: "a4", render: (document: PdfDocument) => {
    const pageWidth = document.internal.pageSize.getWidth();
    const pageHeight = document.internal.pageSize.getHeight();
    const title = factory && factory !== "All" ? `DAILY LIQUOR REPORT : ${factory.toUpperCase()}` : "DAILY LIQUOR REPORT";
    const headerY = addPdfHeader(document, { title, documentDate: formatDate(date) || date });
    const body: (string | number)[][] = [];
    let lastMark = "";
    rows.forEach((row) => {
      if (lastMark && row.mark !== lastMark) body.push([{ content: "", colSpan: 13, styles: { minCellHeight: 1.5, lineWidth: 0, fillColor: [255,255,255] } } as never]);
      body.push([row.invoice, row.mark.toUpperCase(), row.grade, row.bags ? row.bags.toLocaleString("en-IN") : "",
        row.kgs ? row.kgs.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : "", formatDate(row.arrival_date) || "",
        row.appearance, row.infusion, row.liquor, row.tf, row.remarks, "", row.manager_liquor_report]);
      lastMark = row.mark;
    });
    autoTable(document, {
      startY: headerY + 1, margin: { left: MARGIN, right: MARGIN, top: 4, bottom: 9 },
      head: [["INVOICE","MARK","GRADE","BAGS","KGS","ARRIVAL DATE","APPEARANCE","INFUSION","LIQUOR","T/F","REMARKS","GL EXPECTED RATE","MANAGER'S LIQUOR REPORT"]],
      body, theme: "grid",
      styles: { font: "helvetica", fontSize: 6.2, cellPadding: 1, textColor: 0, lineColor: [90,90,90], lineWidth: .15, overflow: "linebreak", valign: "middle" },
      headStyles: { fillColor: [230,237,243], textColor: [20,40,60], fontStyle: "bold", fontSize: 6, halign: "center" },
      columnStyles: { 0:{cellWidth:17},1:{cellWidth:28,fontStyle:"bold"},2:{cellWidth:13},3:{cellWidth:10,halign:"right"},4:{cellWidth:13,halign:"right"},5:{cellWidth:17},6:{cellWidth:32},7:{cellWidth:32},8:{cellWidth:32},9:{cellWidth:10},10:{cellWidth:30},11:{cellWidth:20},12:{cellWidth:42} },
      didParseCell: (data) => {
        if (data.section === "body" && Array.isArray(data.row.raw) && data.row.raw.length === 1) {
          data.cell.styles.minCellHeight = 1.5; data.cell.styles.fillColor = [255,255,255]; data.cell.styles.lineWidth = 0; data.cell.styles.cellPadding = 0;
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
