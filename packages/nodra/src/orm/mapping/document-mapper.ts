import { Document } from "../../core/document/document";
import type { DocTypeDefinition } from "../../core/doctype/schema";
import type { ORMOptions } from "../types";
import type { Row } from "../child-table/repository";

type Field = DocTypeDefinition["fields"][number];
const isTable = (field: Field): boolean =>
  field.fieldtype === "Table" || field.fieldtype === "Table MultiSelect";

/** Converts persisted parent rows to Documents and Documents back to row data. */
export class DocumentMapper {
  constructor(
    private readonly childTables: boolean,
    private readonly documentFactory?: ORMOptions["documentFactory"],
  ) {}

  buildInsertData(doc: Document, meta: DocTypeDefinition): Row {
    const data: Row = {
      name: doc.name, owner: doc.owner, creation: doc.creation,
      modified: doc.modified, modified_by: doc.modified_by,
      docstatus: doc.docstatus, idx: doc.idx,
    };
    for (const field of meta.fields) {
      if (this.childTables && isTable(field)) continue;
      const value = doc.get(field.fieldname);
      if (value !== undefined) data[field.fieldname] = value;
    }
    return data;
  }

  buildUpdateData(doc: Document, meta: DocTypeDefinition): Row {
    const data: Row = { modified: doc.modified, modified_by: doc.modified_by };
    for (const field of meta.fields) {
      if (this.childTables && isTable(field)) continue;
      const value = doc.get(field.fieldname);
      if (value !== undefined) data[field.fieldname] = value;
    }
    return data;
  }

  rowToDocument(meta: DocTypeDefinition, row: Row, children: Row = {}): Document {
    const data: Row = { ...row, ...children, _isNew: false };
    for (const field of meta.fields) {
      if (field.fieldtype !== "Int" && field.fieldtype !== "Float" && field.fieldtype !== "Currency") continue;
      const value = data[field.fieldname];
      if (typeof value !== "string" || value.trim() === "") continue;
      const numberValue = Number(value);
      if (Number.isFinite(numberValue)) data[field.fieldname] = numberValue;
    }
    const doc = this.documentFactory?.(meta, data) ?? new Document(meta, data);
    doc.markAsClean();
    return doc;
  }

  applyRowToDocument(doc: Document, row: Row): void {
    for (const [key, value] of Object.entries(row)) doc.set(key, value);
  }
}
