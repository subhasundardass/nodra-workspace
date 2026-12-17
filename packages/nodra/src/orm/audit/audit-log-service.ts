/**
 * Coordinates Audit Log naming and persistence for ORM document mutations.
 * Snapshot construction remains with the ORM because it depends on document
 * and child-table state at each lifecycle stage.
 */
import { Document } from "../../core/document/document";
import type { DocTypeRegistry } from "../../core/doctype/registry";
import type { Queryable } from "../child-table/repository";
import { recordAuditLog, type RecordAuditLogInput } from "../audit-log";
import { NamingSeriesService } from "../naming/series";

const DEFAULT_USER = "Administrator";

export class AuditLogService {
  constructor(
    private readonly registry: DocTypeRegistry,
    private readonly naming: NamingSeriesService,
  ) {}

  async generateName(db: Queryable, user: string | null | undefined, now: Date): Promise<string> {
    const meta = this.registry.get("Audit Log");
    const actor = user ?? DEFAULT_USER;
    const auditDoc = new Document(meta, {
      owner: actor,
      creation: now,
      modified: now,
      modified_by: actor,
      docstatus: 0,
    });
    return this.naming.generateName(db, meta, auditDoc, now);
  }

  async record(
    db: Queryable,
    input: Omit<RecordAuditLogInput, "name">,
    now: Date,
  ): Promise<boolean> {
    const name = await this.generateName(db, input.user ?? null, now);
    return this.recordNamed(db, { ...input, name });
  }

  recordNamed(db: Queryable, input: RecordAuditLogInput): Promise<boolean> {
    return recordAuditLog(db, input);
  }
}
