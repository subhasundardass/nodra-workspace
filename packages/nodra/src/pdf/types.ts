import type { jsPDF } from "jspdf";
import type { PdfMargins } from "./pdf-layout";

export type PdfColumn<T> = {
  header: string;
  key: keyof T & string;
  align?: "left" | "center" | "right";
  format?: (value: unknown, row: T) => string;
};

export type PdfGroup<T> = {
  heading: string;
  rows: T[];
  total?: Partial<Record<keyof T, string | number>>;
};

export type PdfCompanyDetails = {
  name?: string;
  logo?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  gstin?: string;
};

/** Options consumed by the shared PDF header renderer. */
export type PdfHeaderOptions = {
  title: string;
  subtitle?: string;
  company?: PdfCompanyDetails;
};

export type PdfOptions<T> = {
  title: string;
  subtitle?: string;
  company?: PdfCompanyDetails;
  columns: PdfColumn<T>[];
  rows?: T[];
  groups?: PdfGroup<T>[];
  filename?: string;
  footerText?: string;
  margins?: Partial<PdfMargins>;
  orientation?: "portrait" | "landscape";
  format?: string | number[];
};

export type PdfRenderOptions = {
  orientation?: "portrait" | "landscape";
  format?: string | number[];
  render: (pdf: jsPDF) => void;
};

export type PdfDocument = jsPDF;
