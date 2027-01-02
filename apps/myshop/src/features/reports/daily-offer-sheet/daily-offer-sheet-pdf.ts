import autoTable from "jspdf-autotable";
import { createPDF } from "nodra/pdf";
import type { PdfDocument } from "nodra/pdf";
import { addPdfHeader } from "@/lib/pdf/pdf-header";
import { formatDate } from "@/lib/format";

export type DailyOfferSheetRow = {
  offer_no: string; broker_type: string; lot_no: string; mark: string; grade: string;
  bags: number; kgs: number; total_kgs: number; arrival_date: string;
  app_inf_liq: string; tf: string; tata_rate: number | null; hul_rate: number | null;
  asking_rate: number | null; bins_rate: number | null; bid: number | null;
  broker: string; last_update: string; remarks: string;
};
const text = (value: unknown) => String(value ?? "").trim() || "-";
const reportDate = (value: string) => {
  const normalized = value.trim();
  if (!normalized) return "-";
  // Date fields may arrive as ISO timestamps; format the date portion
  // so timezone conversion cannot shift the calendar date.
  const dateOnly = /^\\d{4}-\\d{2}-\\d{2}/.exec(normalized)?.[0] ?? normalized;
  return formatDate(dateOnly) || normalized;
};
const number = (value: unknown) => value === null || value === undefined || value === ""
  ? "-" : Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function generateDailyOfferSheetPdf(rows: DailyOfferSheetRow[], date: string) {
  const pdf = createPDF({
    orientation: "landscape", format: "a3",
    render: (document: PdfDocument) => {
      const width = document.internal.pageSize.getWidth();
      const height = document.internal.pageSize.getHeight();
      const top = addPdfHeader(document, { title: "DAILY OFFER LETTER", documentDate: formatDate(date) || date });
      const body = rows.map((row) => [
        text(row.lot_no), text(row.mark).toUpperCase(), text(row.grade),
        number(row.bags), number(row.kgs), number(row.total_kgs), reportDate(row.arrival_date),
        text(row.app_inf_liq), text(row.tf), number(row.tata_rate), number(row.hul_rate),
        number(row.asking_rate), number(row.bins_rate), number(row.bid), text(row.broker),
        text(row.last_update ? formatDate(row.last_update) : ""), text(row.remarks),
      ]);
      autoTable(document, {
        startY: top + 1, margin: { left: 5, right: 5, top: 5, bottom: 10 },
        head: [["LOT NO.","MARK","GRADE","BAGS","KGS","TOTAL KGS","ARRIVAL DATE","APP / INF / LIQ","T/F","TATA","HUL","ASK RATE","BINS RATE","BID","BROKER","LAST UPDATE","REMARKS"]],
        body, theme: "grid",
        styles: { font: "helvetica", fontSize: 7, cellPadding: 1.4, textColor: 0, lineColor: [0,0,0], lineWidth: 0.25, valign: "middle", overflow: "linebreak" },
        headStyles: { fillColor: [235,235,235], textColor: 0, fontStyle: "bold", halign: "center", lineColor: [0,0,0], lineWidth: 0.3 },
        columnStyles: {
          0:{cellWidth:22},1:{cellWidth:35,fontStyle:"bold"},2:{cellWidth:17},3:{cellWidth:12},
          4:{cellWidth:14},5:{cellWidth:17},6:{cellWidth:20},7:{cellWidth:45},8:{cellWidth:20},
          9:{cellWidth:17},10:{cellWidth:17},11:{cellWidth:19},12:{cellWidth:19},13:{cellWidth:17},
          14:{cellWidth:22},15:{cellWidth:22},16:{cellWidth:38},
        },
        showHead: "everyPage", rowPageBreak: "avoid",
      });
      const pages = document.getNumberOfPages();
      for (let page = 1; page <= pages; page++) {
        document.setPage(page); document.setFont("helvetica","normal"); document.setFontSize(7); document.setTextColor(100,100,100);
        document.text("FOR OFFICE USE ONLY", 5, height - 4);
        document.text(`Page ${page} of ${pages}`, width - 5, height - 4, { align: "right" });
      }
    },
  });
  pdf.save(`Daily-Offer-Letter-${date}.pdf`);
  return pdf;
}
