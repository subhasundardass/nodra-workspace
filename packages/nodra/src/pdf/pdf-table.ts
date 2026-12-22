import type { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

import type { PdfColumn } from "./types";
import { formatPdfValue } from "./pdf-formatters";
import type { PdfLayoutContext } from "./pdf-layout";

type PdfWithAutoTable = jsPDF & { lastAutoTable?: { finalY: number } };

export function addPdfTable<T>(
  pdf: jsPDF,
  columns: PdfColumn<T>[],
  rows: T[],
  layout?: PdfLayoutContext,
): void {
  autoTable(pdf, {
    columns: columns.map((column) => ({
      header: column.header,
      dataKey: column.key,
    })),

    body: rows.map((row) => {
      const result: Record<string, string> = {};

      for (const column of columns) {
        const value = row[column.key];

        result[column.key] = column.format
          ? column.format(value, row)
          : formatPdfValue(value);
      }

      return result;
    }),

    startY: layout ? Math.max(layout.cursor.y, 38) : 38,
    theme: "grid",

    headStyles: {
      fontStyle: "bold",
      fontSize: 9,
    },

    bodyStyles: {
      fontSize: 8,
    },

    styles: {
      cellPadding: 3,
      overflow: "linebreak",
    },

    columnStyles: Object.fromEntries(
      columns
        .filter((column) => column.align || column.width)
        .map((column) => [column.key, {
          ...(column.align ? { halign: column.align } : {}),
          ...(column.width ? { cellWidth: column.width } : {}),
        }]),
    ),

    margin: layout
      ? {
          top: Math.max(layout.margins.top, 38),
          right: layout.margins.right,
          bottom: layout.margins.bottom,
          left: layout.margins.left,
        }
      : {
          top: 38,
          right: 14,
          bottom: 18,
          left: 14,
        },
  });

  if (layout) {
    const finalY = (pdf as PdfWithAutoTable).lastAutoTable?.finalY;
    if (typeof finalY === "number") layout.cursor.y = finalY;
  }
}
