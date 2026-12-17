/**
 * Nodra ORM
 *
 * Create, read, update, delete, query, and manage document workflows.
 * Supports transactions, permissions, naming rules, validation,
 * optional child tables, and advanced query filters.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import type { Database } from "../database/connection";
import type { DocTypeRegistry } from "../core/doctype/registry";
import type { WorkflowActionHooks } from "./workflow-hooks";
import type { DocTypeDefinition } from "../core/doctype/schema";
import { Document } from "../core/document/document";
import { validateDocument } from "../core/validation/validator";
import { generateHash, toTableName } from "../core/doctype/naming";
import { NotFoundError, ValidationError } from "../core/errors";
import { QueryBuilder } from "../database/query-builder";
import { withTransaction } from "../database/transaction";
import { recordAuditLog } from "./audit-log";
import { hasFieldPermission } from "../permissions/field-permission";
import type { UserContext } from "../permissions/permission";

import {
  toWorkflowDefinition,
  WorkflowExecutor,
  WorkflowManager,
  WorkflowExecutionError,
} from "../workflow";

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class PermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermissionError";
  }
}
/** Someone else saved this document after you loaded it. */
export class StaleDocumentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StaleDocumentError";
  }
}
export class DocStatusError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DocStatusError";
  }
}

// ---------------------------------------------------------------------------
// Session context (AsyncLocalStorage)
// ---------------------------------------------------------------------------

export interface SessionContext {
  user: string;
  roles: string[];
  /** e.g. { Branch: ['BR-01'] } -> user only sees docs linked to that branch. */
  userPermissions?: Record<string, string[]>;
}

// Kept on globalThis so the session is visible even if this module gets loaded
// twice (e.g. via "nodra" and "nodra/orm/crud.js" under Vite/Nitro).
const SESSION_KEY = Symbol.for("nodra.sessionStore");
const g = globalThis as unknown as {
  [SESSION_KEY]?: AsyncLocalStorage<SessionContext>;
};
const sessionStore = (g[SESSION_KEY] ??=
  new AsyncLocalStorage<SessionContext>());

/** Run `fn` (e.g. your request handler) as this user. */
export function runWithSession<T>(ctx: SessionContext, fn: () => T): T {
  return sessionStore.run(ctx, fn);
}
export function getSession(): SessionContext | undefined {
  return sessionStore.getStore();
}
/** For scripts, migrations, seeders when enforcePermissions is on. */
export function runAsAdministrator<T>(fn: () => T): T {
  return sessionStore.run(
    { user: "Administrator", roles: ["Administrator"] },
    fn,
  );
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Operator =
  | "="
  | "!="
  | ">"
  | ">="
  | "<"
  | "<="
  | "like"
  | "not like"
  | "in"
  | "not in"
  | "between"
  | "is";

export type FilterTuple =
  | [field: string, op: Operator, value: unknown]
  | [doctype: string, field: string, op: Operator, value: unknown];

/** A plain object (as before) or a Frappe tuple list. */
export type Filters = Record<string, unknown> | FilterTuple[];

/**
 * Options for the getList operation.
 */
export interface ListOptions {
  filters?: Filters;
  orFilters?: Filters;
  /** 'name', '*', 'member.member_name', 'sum(amount) as total', 'count(*)' */
  fields?: string[];
  orderBy?: string;
  /** 'status' or 'member.group.branch, status' */
  groupBy?: string;
  distinct?: boolean;
  limit?: number;
  offset?: number;
}

export interface ORMOptions {
  /** Load/save/delete rows of Table fields in child tables. Default: false. */
  childTables?: boolean;
  /** Check that Link / Dynamic Link targets exist before insert/update. Default: false. */
  validateLinks?: boolean;
  /** Enforce doctype `permissions` + session userPermissions. Default: false. */
  enforcePermissions?: boolean;
  /** Enforce DocType `field_permissions` on ORM reads and writes. Default: false. */
  enforceFieldPermissions?: boolean;
  /** Reject saves when the row changed since the document was loaded. Default: false. */
  staleCheck?: boolean;
  /** Override where the session comes from (default: runWithSession / AsyncLocalStorage). */
  getSession?: () => SessionContext | undefined;
  /** Workflow action handlers keyed by configured action name. */
  workflowHooks?: WorkflowActionHooks;
  /** Application DocType event hooks, invoked inside the ORM lifecycle. */
  documentEventHooks?: (
    doctype: string,
    event: string,
    doc: Record<string, unknown>,
  ) => Promise<void>;
  /**
   * Creates the registered controller for a DocType.
   * Falls back to Document when no controller is registered.
   */
  documentFactory?: (
    meta: DocTypeDefinition,
    data: Record<string, unknown>,
  ) => Document;
}

/**
 * Defines a reverse Link relation loaded by getAll().
 *
 * The related DocType must contain a Link field pointing
 * to the parent DocType.
 */
export interface RelationOptions {
  /** Related DocType name. */
  doctype: string;

  /** Link field in the related DocType pointing to the parent. */
  linkField: string;

  /** Return the first matching row or all matching rows. */
  type: "one" | "many";

  /** Ordering of related rows. Important when type is "one". */
  orderBy?: string;

  /** Filters applied to related records. */
  filters?: Filters;

  /** Fields returned for each related record. */
  fields?: string[];

  /** Relationship direction. Defaults to reverse for backward compatibility. */
  direction?: "forward" | "reverse";
}

/** Options for getAll(), including optional reverse relations. */
export interface GetAllOptions extends ListOptions {
  withRelations?: Record<string, RelationOptions>;
}

/** Shape read from doctype meta (all optional, cast so your schema type needs no change). */
interface PermRule {
  role: string;
  read?: boolean;
  write?: boolean;
  create?: boolean;
  delete?: boolean;
  submit?: boolean;
  cancel?: boolean;
  if_owner?: boolean;
}
type PType = "read" | "write" | "create" | "delete" | "submit" | "cancel";
type Mode = "update" | "submit" | "cancel";

type Row = Record<string, unknown>;
/** What the ORM needs from either the pool-backed Database or a transaction client. */
interface Queryable {
  query<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<number>;
}
type Field = DocTypeDefinition["fields"][number];
interface Cond {
  doctype?: string;
  field: string;
  op: Operator;
  value: unknown;
}

/** Default user for auto-populated fields when no session context is available. */
const DEFAULT_USER = "Administrator";

const OPS = new Set([
  "=",
  "!=",
  ">",
  ">=",
  "<",
  "<=",
  "like",
  "not like",
  "in",
  "not in",
  "between",
  "is",
]);
const NO_COLUMN = new Set([
  "Table",
  "Table MultiSelect",
  "Section Break",
  "Column Break",
  "Tab Break",
  "HTML",
  "Button",
  "Heading",
]);
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const AGG =
  /^(count|sum|avg|min|max)\(\s*(distinct\s+)?(\*|[A-Za-z_][A-Za-z0-9_.]*)\s*\)(?:\s+as\s+([A-Za-z_][A-Za-z0-9_]*))?$/i;

const ftype = (f: Field): string => f.fieldtype as string;
const isTable = (f: Field): boolean =>
  ftype(f) === "Table" || ftype(f) === "Table MultiSelect";
const hasColumn = (f: Field): boolean => !NO_COLUMN.has(ftype(f));
const opts = (f: Field): string =>
  (f as { options?: string }).options as string;
const allowOnSubmit = (f: Field): boolean =>
  !!(f as { allow_on_submit?: boolean }).allow_on_submit;
const toMs = (v: unknown): number =>
  v instanceof Date ? v.getTime() : new Date(v as string).getTime();
const pad2 = (n: number): string => String(n).padStart(2, "0");

/** Validate an identifier (injection-safe). Lowercase names are quoted, others left as-is. */
function ident(name: string): string {
  if (!IDENT.test(name)) throw new Error(`Invalid field name: ${name}`);
  return /[A-Z]/.test(name) ? name : `"${name}"`;
}

function isOpValue(v: unknown): v is [string, unknown] {
  return (
    Array.isArray(v) &&
    v.length === 2 &&
    typeof v[0] === "string" &&
    OPS.has(v[0].toLowerCase())
  );
}

/** True when the call uses anything the original ORM could not do. */
function isAdvanced(o?: Partial<ListOptions>): boolean {
  if (!o) return false;
  if (o.orFilters || o.groupBy || o.distinct) return true;
  if (Array.isArray(o.filters)) return true;
  if (o.filters) {
    for (const [k, v] of Object.entries(o.filters)) {
      if (k.includes(".") || isOpValue(v)) return true;
    }
  }
  if (o.fields?.some((f) => f.includes(".") || f.includes("("))) return true;
  // Use the validated query compiler for every sorted or paginated list.
  // This ensures deterministic tie-breaking and consistent sort validation
  // instead of falling back to the legacy single-column query path.
  if (o.orderBy || o.limit !== undefined || o.offset !== undefined) return true;
  return false;
}

function normalize(filters?: Filters): Cond[] {
  if (!filters) return [];
  if (Array.isArray(filters)) {
    return filters.map((f) =>
      f.length === 4
        ? { doctype: f[0], field: f[1], op: f[2], value: f[3] }
        : { field: f[0], op: f[1] as Operator, value: f[2] },
    );
  }
  return Object.entries(filters).map(([field, v]) =>
    isOpValue(v)
      ? { field, op: v[0].toLowerCase() as Operator, value: v[1] }
      : { field, op: "=" as Operator, value: v },
  );
}

class Ctx {
  params: unknown[] = [];
  joins = new Map<string, string>();
  p(v: unknown): string {
    this.params.push(v);
    return `$${this.params.length}`;
  }
}

// ---------------------------------------------------------------------------
// ORM
// ---------------------------------------------------------------------------

/**
 * High-level ORM providing CRUD operations with lifecycle hooks and validation.
 */
export class ORM {
  private readonly db: Database;
  private readonly registry: DocTypeRegistry;
  private readonly options: ORMOptions;
  /** Where queries run: the pool-backed Database, or one transaction client. */
  private q: Queryable;
  private inTx = false;
  private readonly workflowTransitionDocs = new Set<string>();

  constructor(
    db: Database,
    registry: DocTypeRegistry,
    options: ORMOptions = {},
  ) {
    this.db = db;
    this.q = db;
    this.registry = registry;
    this.options = options;
  }

  /**
   * Run several ORM calls in ONE database transaction (BEGIN ... COMMIT, ROLLBACK on throw).
   * `fn` receives an ORM bound to the transaction; use it for every call that must be atomic.
   * Calling transaction() on that ORM again joins the same transaction (no nesting).
   *
   *   await app.orm.transaction(async (tx) => {
   *     await tx.insert(loan);
   *     await tx.submit(loan);
   *   });
   */
  async transaction<T>(fn: (orm: ORM) => Promise<T>): Promise<T> {
    if (this.inTx) return fn(this);
    return withTransaction(this.db, (client) => {
      const scoped = new ORM(this.db, this.registry, this.options);
      scoped.q = client;
      scoped.inTx = true;
      return fn(scoped);
    });
  }

  get database(): Database {
    return this.db;
  }

  /**
   * Execute a configured workflow action and persist it through the normal
   * update lifecycle. The row lock and update share one transaction.
   */
  async transition(doc: Document, action: string): Promise<Document> {
    return this.transaction(async (tx) => {
      const meta = tx.registry.get(doc.doctype);
      tx.assertNotVirtual(meta, "transition");

      const workflow = tx.workflowComponents(meta);

      if (!workflow) {
        throw new WorkflowExecutionError(
          `${meta.name} has no configured workflow`,
        );
      }

      const session = tx.session();

      if (!session?.user) {
        throw new PermissionError(
          `An authenticated session is required to transition ${meta.name}`,
        );
      }

      const tableName = toTableName(meta.name);

      // Lock and read the latest persisted document.
      const stored = await tx.q.queryOne<Row>(
        `SELECT * FROM ${tableName} WHERE name = $1 FOR UPDATE`,
        [doc.name],
      );

      if (!stored) {
        throw new NotFoundError(meta.name, doc.name);
      }

      tx.checkDocAccess(meta, "write", (key) => stored[key]);

      const children = tx.hasChildren(meta)
        ? await tx.loadChildren(tx.q, meta, doc.name)
        : {};

      const fresh = tx.rowToDocument(meta, stored, children);

      // The workflow executor operates on a plain object.
      const workflowDoc: Record<string, unknown> = {
        name: fresh.name,
        docstatus: fresh.docstatus,
      };

      for (const field of meta.fields) {
        workflowDoc[field.fieldname] = fresh.get(field.fieldname);
      }

      // Validate and apply the requested workflow action.
      await workflow.executor.applyTransition(
        meta.name,
        workflowDoc,
        action,
        session.user,
        session.roles,
      );

      // Synchronize the resulting workflow state with the Document.
      fresh.set(workflow.stateField, workflowDoc[workflow.stateField]);

      if (workflowDoc.docstatus !== undefined) {
        fresh.docstatus = Number(workflowDoc.docstatus);
      }

      // Run the hook registered for this specific DocType and action.
      const handler = tx.options.workflowHooks?.[`${meta.name}.${action}`];

      if (handler) {
        await handler({
          orm: tx,
          doc: fresh,
          action,
          user: session.user,
          roles: session.roles,
        });
      }

      const key = tx.workflowTransitionKey(meta.name, fresh.name);

      tx.workflowTransitionDocs.add(key);

      try {
        // Preserve the existing document lifecycle and database update.
        return await tx.update(fresh);
      } finally {
        tx.workflowTransitionDocs.delete(key);
      }
    });
  }

  // ===========================================================================
  // insert
  // ===========================================================================

  /**
   * Lifecycle: beforeValidate → validate → beforeInsert → beforeSave → DB INSERT → afterSave → afterInsert
   */

  async insert(doc: Document): Promise<Document> {
    // Keep naming, validation, lifecycle hooks, document/child writes, audit
    // logging, and post-save hooks in one atomic unit. Nested calls already
    // bound to a transaction reuse that transaction.
    if (!this.inTx) {
      return this.transaction((tx) => tx.insert(doc));
    }

    const meta = this.registry.get(doc.doctype);
    this.assertNotVirtual(meta, "insert into");
    const now = new Date();
    const user = this.user();
    const a = this.access(meta, "create");

    // Generate the name before workflow initialization.
    if (!doc.name) {
      doc.name = await this.generateName(meta, doc, now);
    }

    if (!doc.owner) {
      doc.owner = user ?? DEFAULT_USER;
    }

    if (!a.bypass && user) {
      doc.owner = user;
    }

    doc.creation = now;
    doc.modified = now;

    if (user) {
      doc.modified_by = user;
    } else if (!doc.modified_by) {
      doc.modified_by = doc.owner;
    }

    if (this.isSubmittable(meta)) {
      doc.docstatus = 0;
    }

    // Initialize workflow state before validation and lifecycle hooks.
    const workflow = this.workflowComponents(meta);

    if (workflow) {
      const workflowDoc: Record<string, unknown> = {
        name: doc.name,
        docstatus: doc.docstatus,
      };

      for (const field of meta.fields) {
        workflowDoc[field.fieldname] = doc.get(field.fieldname);
      }

      workflow.executor.initializeDocument(
        meta.name,
        workflowDoc,
        user ?? DEFAULT_USER,
      );

      doc.set(workflow.stateField, workflowDoc[workflow.stateField]);

      if (workflowDoc.docstatus !== undefined) {
        doc.docstatus = Number(workflowDoc.docstatus);
      }
    }

    // Lifecycle: pre-validation
    await this.runDocumentEventHook(doc, "before_validate");
    await doc.beforeValidate();
    await doc.validate();
    await this.runDocumentEventHook(doc, "validate");

    // Framework validation
    validateDocument(doc, meta);

    if (this.options.validateLinks) {
      await this.validateLinks(doc, meta);
    }

    this.checkUserPerms(meta, a.s, this.docGetter(doc));

    // Lifecycle: pre-insert/save
    await doc.beforeInsert();
    await this.runDocumentEventHook(doc, "before_insert");
    await doc.beforeSave();
    await this.runDocumentEventHook(doc, "before_save");

    this.assertFieldWriteAccess(
      meta,
      doc,
      meta.fields
        .filter((field) => doc.get(field.fieldname) !== undefined)
        .map((field) => field.fieldname),
    );

    const withChildren = this.hasChildren(meta);
    // Audit logging must share the document's transaction.
    const transactional = withChildren || meta.name !== "Audit Log";

    await this.run(transactional, async (db) => {
      const data = this.buildInsertData(doc, meta);
      const tableName = toTableName(doc.doctype);
      const qb = new QueryBuilder(tableName).insert(data);
      const { sql, params } = qb.build();

      const rows = await db.query<Row>(sql, params);
      const row = rows[0];

      if (row) {
        this.applyRowToDocument(doc, row);
      }

      if (withChildren) {
        await this.saveChildren(db, doc, meta, now);
      }
      // Record creation only after the document and its children
      // have been written successfully.
      if (meta.name !== "Audit Log") {
        const auditMeta = this.registry.get("Audit Log");

        // Create an Audit Log document so naming follows its own DocType.
        const auditDoc = new Document(auditMeta, {
          owner: user ?? DEFAULT_USER,
          creation: now,
          modified: now,
          modified_by: user ?? DEFAULT_USER,
          docstatus: 0,
        });

        const auditName = await this.generateName(auditMeta, auditDoc, now);

        // Capture the persisted parent and child rows. Reading the child
        // rows back from this transaction records the exact data committed,
        // including generated child names and normalized database values.
        const afterChildren = withChildren
          ? await this.loadChildren(db, meta, doc.name)
          : {};
        const after: Record<string, unknown> = {
          name: doc.name,
          owner: doc.owner,
          creation: doc.creation,
          modified: doc.modified,
          modified_by: doc.modified_by,
          docstatus: doc.docstatus,
          ...afterChildren,
        };

        for (const field of meta.fields) {
          if (isTable(field)) continue;

          const value = doc.get(field.fieldname);
          if (value !== undefined) {
            after[field.fieldname] = value;
          }
        }

        await recordAuditLog(db, {
          name: auditName,
          referenceDoctype: meta.name,
          referenceName: doc.name,
          action: "create",
          user: user ?? DEFAULT_USER,
          after,
        });
      }
    });

    // Mark as persisted
    doc.setIsNew(false);
    doc.markAsClean();

    // Lifecycle: post-save/insert
    await doc.afterSave();
    await this.runDocumentEventHook(doc, "after_save");
    await doc.afterInsert();
    await this.runDocumentEventHook(doc, "after_insert");
    await this.runDocumentEventHook(doc, "on_update");

    return doc;
  }

  // ===========================================================================
  // getDoc
  // ===========================================================================

  /**
   * @throws {NotFoundError} If the document does not exist.
   * @throws {PermissionError} If permissions are enforced and read is not allowed.
   */
  async getDoc(doctype: string, name: string): Promise<Document> {
    const meta = this.registry.get(doctype);
    this.assertNotVirtual(meta, "read");
    const tableName = toTableName(doctype);

    const row = await this.q.queryOne<Row>(
      `SELECT * FROM ${tableName} WHERE name = $1`,
      [name],
    );

    if (!row) {
      throw new NotFoundError(doctype, name);
    }

    this.checkDocAccess(meta, "read", (k) => row[k]);

    const children = this.hasChildren(meta)
      ? await this.loadChildren(this.q, meta, name)
      : {};
    return this.rowToDocument(
      meta,
      this.filterReadableFields(meta, { ...row, ...children }),
    );
  }

  // ===========================================================================
  // getFirst
  // ===========================================================================

  /**
   * Retrieves the first document matching the specified filters.
   *
   * @param doctype - The DocType to search.
   * @param options - Optional filters, selected fields, and sorting.
   * @returns The matching Document, or null if no document is found.
   */
  async getFirst(
    doctype: string,
    options?: {
      filters?: Record<string, unknown>;
      fields?: string[];
      orderBy?: string;
    },
  ): Promise<Document | null> {
    const meta = this.registry.get(doctype);
    this.assertNotVirtual(meta, "read");

    const requestedFields = options?.fields;

    // Table fields are stored separately from parent-table columns.
    const childFieldNames = new Set(
      meta.fields.filter(isTable).map((field) => field.fieldname),
    );

    const queryFields = requestedFields?.length
      ? requestedFields.filter((field) => !childFieldNames.has(field))
      : requestedFields;

    const needsChildren = requestedFields?.some((field) =>
      childFieldNames.has(field),
    );

    // Always include name because child loading requires it.
    const fields =
      queryFields && needsChildren
        ? [...new Set([...queryFields, "name"])]
        : queryFields;

    const listOptions = {
      ...options,
      fields,
      limit: 1,
    };

    let row: Row | null = null;

    // Use the advanced query compiler when required.
    if (
      isAdvanced(listOptions) ||
      this.options.enforcePermissions ||
      (this.options.enforceFieldPermissions && !!meta.field_permissions?.length)
    ) {
      const rows = await this.queryRows(doctype, listOptions);
      row = rows[0] ?? null;
    } else {
      const tableName = toTableName(doctype);
      const qb = new QueryBuilder(tableName);

      // Select fields.
      if (fields && fields.length > 0) {
        qb.select(...fields);
      } else {
        qb.select("*");
      }

      // Filters.
      if (options?.filters) {
        for (const [key, value] of Object.entries(options.filters)) {
          qb.where(key, "=", value);
        }
      }

      // Order by.
      if (options?.orderBy) {
        const parts = options.orderBy.split(/\s+/);
        const column = parts[0]!;
        const direction = (
          parts[1]?.toLowerCase() === "desc" ? "desc" : "asc"
        ) as "asc" | "desc";

        qb.orderBy(column, direction);
      }

      qb.limit(1);

      const { sql, params } = qb.build();
      row = await this.q.queryOne<Row>(sql, params);
    }

    if (!row) {
      return null;
    }

    // Check read permission on the matched document.
    this.checkDocAccess(meta, "read", (key) => row![key]);

    // Load child tables.
    const children =
      this.hasChildren(meta) && typeof row.name === "string"
        ? await this.loadChildren(this.q, meta, row.name)
        : {};

    return this.rowToDocument(
      meta,
      this.filterReadableFields(meta, { ...row, ...children }),
    );
  }

  /**
   * Load child-table rows for multiple parent documents.
   *
   * Executes one query per Table field instead of one query
   * per parent document.
   */
  private async loadChildrenBatch(
    db: Queryable,
    meta: DocTypeDefinition,
    parentNames: string[],
  ): Promise<Map<string, Row>> {
    const result = new Map<string, Row>();

    if (parentNames.length === 0) {
      return result;
    }

    const tableFields = meta.fields.filter(isTable);

    // Initialize every parent with an empty array for each Table field.
    for (const name of parentNames) {
      const children: Row = {};

      for (const field of tableFields) {
        children[field.fieldname] = [];
      }

      result.set(name, children);
    }

    // Fetch each child DocType in one batch query.
    const batches = await Promise.all(
      tableFields.map(async (field) => {
        const rows = await db.query<Row>(
          `SELECT *
         FROM ${toTableName(opts(field))}
         WHERE parent = ANY($1)
           AND parenttype = $2
           AND parentfield = $3
         ORDER BY parent, idx`,
          [parentNames, meta.name, field.fieldname],
        );

        return {
          fieldname: field.fieldname,
          rows,
        };
      }),
    );

    // Group child rows by their parent document.
    for (const batch of batches) {
      for (const row of batch.rows) {
        const parentName = row.parent;

        if (typeof parentName !== "string") {
          continue;
        }

        const children = result.get(parentName);

        if (!children) {
          continue;
        }

        const fieldRows = children[batch.fieldname] as Row[];
        fieldRows.push(row);
      }
    }

    return result;
  }

  // ===========================================================================
  // getList  (returns Document[] exactly as before)
  // ===========================================================================

  async getList(doctype: string, options?: ListOptions): Promise<Document[]> {
    const meta = this.registry.get(doctype);
    this.assertNotVirtual(meta, "list");

    // Table fields are stored separately, not as parent-table columns.
    const childFieldNames = new Set(
      meta.fields.filter(isTable).map((field) => field.fieldname),
    );

    const requestedFields = options?.fields;

    const queryFields = requestedFields?.length
      ? requestedFields.filter((field) => !childFieldNames.has(field))
      : requestedFields;

    // Ensure parent name is available when child fields are requested.
    const needsChildren = requestedFields?.some((field) =>
      childFieldNames.has(field),
    );

    const fields =
      queryFields && needsChildren
        ? [...new Set([...queryFields, "name"])]
        : queryFields;

    const listOptions = options ? { ...options, fields } : undefined;

    // Load child tables for every document.
    // const toDocuments = async (rows: Row[]): Promise<Document[]> => {
    //   return Promise.all(
    //     rows.map(async (row) => {
    //       const children =
    //         this.hasChildren(meta) && typeof row.name === "string"
    //           ? await this.loadChildren(this.q, meta, row.name)
    //           : {};

    //       return this.rowToDocument(meta, row, children);
    //     }),
    //   );
    // };

    //** Improved Version */
    // Batch-load child tables, then hydrate each parent document.
    const toDocuments = async (rows: Row[]): Promise<Document[]> => {
      if (rows.length === 0) {
        return [];
      }

      if (!this.hasChildren(meta)) {
        return rows.map((row) => this.rowToDocument(meta, row));
      }

      const parentNames = rows
        .map((row) => row.name)
        .filter(
          (name): name is string => typeof name === "string" && name.length > 0,
        );

      const childrenByParent = await this.loadChildrenBatch(
        this.q,
        meta,
        parentNames,
      );

      return rows.map((row) => {
        const children =
          typeof row.name === "string"
            ? (childrenByParent.get(row.name) ?? {})
            : {};

        return this.rowToDocument(
          meta,
          this.filterReadableFields(meta, { ...row, ...children }),
        );
      });
    };

    // New features used, or permissions enforced -> new compiler
    if (
      isAdvanced(options) ||
      this.options.enforcePermissions ||
      (this.options.enforceFieldPermissions && !!meta.field_permissions?.length)
    ) {
      const rows = await this.queryRows(doctype, listOptions ?? {});
      return toDocuments(rows);
    }

    // Original query path
    const tableName = toTableName(doctype);
    const qb = new QueryBuilder(tableName);

    // Select fields
    if (fields && fields.length > 0) {
      qb.select(...fields);
    } else {
      qb.select("*");
    }

    // Filters
    if (options?.filters) {
      for (const [key, value] of Object.entries(
        options.filters as Record<string, unknown>,
      )) {
        qb.where(key, "=", value);
      }
    }

    // Order by
    if (options?.orderBy) {
      const parts = options.orderBy.split(/\s+/);
      const column = parts[0]!;
      const direction = (
        parts[1]?.toLowerCase() === "desc" ? "desc" : "asc"
      ) as "asc" | "desc";
      qb.orderBy(column, direction);
    }

    // Pagination
    if (options?.limit !== undefined) {
      qb.limit(options.limit);
    }

    if (options?.offset !== undefined) {
      qb.offset(options.offset);
    }

    const { sql, params } = qb.build();
    const rows = await this.q.query<Row>(sql, params);

    return toDocuments(rows);
  }

  /**
   * Return plain rows with optional reverse Link relations.
   *
   * Relations are loaded in batches:
   * - One query for the parent records.
   * - One query per configured relation.
   *
   * getList() and its Document hydration are not affected.
   */
  async getAll(doctype: string, options: GetAllOptions = {}): Promise<Row[]> {
    const relations = options.withRelations;

    // Preserve the original getAll() query path when relations are not used.
    if (!relations || Object.keys(relations).length === 0) {
      return this.queryRows(doctype, options);
    }

    // Relations require ordinary parent records with a name field.
    // Grouped and aggregate results do not necessarily represent documents.
    if (
      options.groupBy ||
      options.distinct ||
      options.fields?.some((field) => AGG.test(field.trim()))
    ) {
      throw new Error(
        "withRelations cannot be used with groupBy, distinct, or aggregate fields.",
      );
    }

    const requestedFields = options.fields;

    // The parent name is needed to match related Link records.
    const needsParentName =
      !!requestedFields?.length &&
      !requestedFields.includes("*") &&
      !requestedFields.includes("name");

    const parentFields = needsParentName
      ? [...requestedFields, "name"]
      : requestedFields;

    // Fetch parent rows using the existing query compiler.
    const parents = await this.queryRows(doctype, {
      ...options,
      fields: parentFields,
    });

    if (parents.length === 0) {
      return [];
    }

    // Load each configured relation.
    const result = await this.loadRelations(doctype, parents, relations);

    // Remove the internally selected name field when the caller
    // did not request it.
    if (needsParentName) {
      for (const row of result) {
        delete row.name;
      }
    }

    return result;
  }

  /**
   * Load reverse relations for a set of parent rows.
   *
   * This method executes one related-record query per relation,
   * then groups the results in memory by the configured Link field.
   */
  private async loadRelations(
    parentDoctype: string,
    parents: Row[],
    relations: Record<string, RelationOptions>,
  ): Promise<Row[]> {
    const parentNames = parents
      .map((parent) => parent.name)
      .filter(
        (name): name is string => typeof name === "string" && name.length > 0,
      );

    if (parentNames.length === 0) {
      throw new Error(
        `Cannot load relations for ${parentDoctype}: parent name was not selected.`,
      );
    }

    const result = parents.map((parent) => ({ ...parent }));

    for (const [relationName, relation] of Object.entries(relations)) {
      if (!relationName.trim()) {
        throw new Error("Relation name cannot be empty.");
      }

      if (!relation.doctype || !relation.linkField) {
        throw new Error(
          `Invalid relation "${relationName}": doctype and linkField are required.`,
        );
      }

      if (relation.type !== "one" && relation.type !== "many") {
        throw new Error(
          `Invalid relation type for "${relationName}". Use "one" or "many".`,
        );
      }

      const direction = relation.direction ?? "reverse";

      const relatedMeta = this.registry.get(relation.doctype);
      this.assertNotVirtual(relatedMeta, "load relation from");

      const linkMeta =
        direction === "forward"
          ? this.registry
              .get(parentDoctype)
              .fields.find((field) => field.fieldname === relation.linkField)
          : relatedMeta.fields.find(
              (field) => field.fieldname === relation.linkField,
            );

      const linkOwner =
        direction === "forward" ? parentDoctype : relation.doctype;

      if (!linkMeta || ftype(linkMeta) !== "Link") {
        throw new Error(
          `${linkOwner}.${relation.linkField} must be a Link field.`,
        );
      }

      const expectedDoctype =
        direction === "forward" ? relation.doctype : parentDoctype;

      if (opts(linkMeta) !== expectedDoctype) {
        throw new Error(
          `${linkOwner}.${relation.linkField} links to ` +
            `"${opts(linkMeta)}", not "${expectedDoctype}".`,
        );
      }

      const relatedFields = relation.fields?.length
        ? [...relation.fields]
        : undefined;

      const relatedFilters: FilterTuple[] = normalize(relation.filters).map(
        (condition): FilterTuple =>
          condition.doctype
            ? [
                condition.doctype,
                condition.field,
                condition.op,
                condition.value,
              ]
            : [condition.field, condition.op, condition.value],
      );

      if (direction === "forward") {
        const linkValues = [
          ...new Set(
            result
              .map((parent) => parent[relation.linkField])
              .filter(
                (value): value is string =>
                  typeof value === "string" && value.length > 0,
              ),
          ),
        ];

        if (linkValues.length === 0) {
          for (const parent of result) {
            parent[relationName] = relation.type === "one" ? null : [];
          }
          continue;
        }

        relatedFilters.push(["name", "in", linkValues]);
      } else {
        relatedFilters.push([relation.linkField, "in", parentNames]);

        if (
          relatedFields &&
          !relatedFields.includes("*") &&
          !relatedFields.includes(relation.linkField)
        ) {
          relatedFields.push(relation.linkField);
        }
      }

      const relatedRows = await this.queryRows(relation.doctype, {
        filters: relatedFilters,
        fields: relatedFields,
        orderBy: relation.orderBy,
      });

      const rowsByKey = new Map<string, Row[]>();

      for (const relatedRow of relatedRows) {
        const key =
          direction === "forward"
            ? relatedRow.name
            : relatedRow[relation.linkField];

        if (typeof key !== "string" || !key) {
          continue;
        }

        const rows = rowsByKey.get(key) ?? [];
        rows.push(relatedRow);
        rowsByKey.set(key, rows);
      }

      for (const parent of result) {
        const key =
          direction === "forward" ? parent[relation.linkField] : parent.name;

        const related =
          typeof key === "string" ? (rowsByKey.get(key) ?? []) : [];

        parent[relationName] =
          relation.type === "one" ? (related[0] ?? null) : related;
      }
    }

    return result;
  }

  // ===========================================================================
  // update / submit / cancel
  // ===========================================================================

  /**
   * Lifecycle: beforeValidate → validate → beforeSave → DB UPDATE → afterSave → onChange
   */
  async update(doc: Document): Promise<Document> {
    return this.persist(doc, "update");
  }

  /** Draft (docstatus 0) -> Submitted (1). Needs doctype `is_submittable`. */
  async submit(doc: Document): Promise<Document> {
    return this.persist(doc, "submit");
  }

  /** Submitted (1) -> Cancelled (2). */
  async cancel(doc: Document): Promise<Document> {
    return this.persist(doc, "cancel");
  }

  /**
   * Persist an existing document using the requested lifecycle operation.
   *
   * For workflow-enabled DocTypes, workflow state and docstatus changes
   * must be performed through `orm.transition(doc, action)`. The workflow
   * engine validates the configured transition and user roles before this
   * method persists the result.
   *
   * Workflow transitions may move docstatus in either direction when the
   * configured workflow permits it, for example `51 -> 0` when reopening
   * a confirmed document. This method does not independently impose
   * monotonically increasing docstatus values on authorized transitions.
   *
   * @param doc - The document instance to persist.
   * @param mode - The lifecycle operation: update, submit, or cancel.
   * @returns The persisted document with database values applied.
   *
   * @throws {DocStatusError} If the requested operation violates the
   *   DocType's document-status rules.
   * @throws {WorkflowExecutionError} If a workflow-enabled document uses
   *   submit/cancel directly or its workflow state is changed outside
   *   an authorized workflow transition.
   * @throws {NotFoundError} If the document does not exist in the database.
   * @throws {StaleDocumentError} If stale checking is enabled and the
   *   document has been modified since it was loaded.
   * @throws {PermissionError} If the current user lacks the required access.
   */

  private async persist(doc: Document, mode: Mode): Promise<Document> {
    // Run the full lifecycle in one transaction, not only the final SQL
    // statements. This keeps validation, controller hooks, row locks,
    // child-table persistence, audit logging, and post-save hooks atomic.
    if (!this.inTx) {
      return this.transaction((tx) => tx.persist(doc, mode));
    }

    const meta = this.registry.get(doc.doctype);
    this.assertNotVirtual(meta, mode);
    const now = new Date();
    const tableName = toTableName(meta.name);
    const user = this.user();
    const submittable = this.isSubmittable(meta);
    const loadedModified: unknown = doc.modified;
    const workflow = this.workflowComponents(meta);

    // Traditional submit/cancel operations require a submittable DocType.
    if (mode !== "update" && !submittable) {
      throw new DocStatusError(`${meta.name} is not submittable`);
    }

    // Workflow-enabled documents must use configured workflow actions.
    if (mode !== "update" && workflow) {
      throw new WorkflowExecutionError(
        `${meta.name} uses a workflow. Use orm.transition(doc, action) ` +
          `instead of ${mode}().`,
      );
    }

    const ptype: PType = mode === "update" ? "write" : mode;
    const access = this.access(meta, ptype);

    doc.modified = now;
    doc.modified_by = user ?? (doc.modified_by || DEFAULT_USER);

    // Run validation for updates and submissions.
    // Cancellation follows its dedicated lifecycle.
    if (mode !== "cancel") {
      await this.runDocumentEventHook(doc, "before_validate");
      await doc.beforeValidate();
      await doc.validate();
      await this.runDocumentEventHook(doc, "validate");

      validateDocument(doc, meta);

      if (this.options.validateLinks) {
        await this.validateLinks(doc, meta);
      }

      this.checkUserPerms(meta, access.s, this.docGetter(doc));
    }

    if (mode === "update") {
      await doc.beforeSave();
      await this.runDocumentEventHook(doc, "before_save");
    }

    if (mode === "submit") {
      await this.hook(doc, "beforeSubmit");
      await this.runDocumentEventHook(doc, "before_submit");
    }

    if (mode === "cancel") {
      await this.hook(doc, "beforeCancel");
      await this.runDocumentEventHook(doc, "before_cancel");
    }

    const withChildren = this.hasChildren(meta);

    //Audit
    const shouldAudit = meta.name !== "Audit Log";

    const needsStored =
      shouldAudit ||
      !!this.options.staleCheck ||
      submittable ||
      !!this.options.enforcePermissions ||
      (!!this.options.enforceFieldPermissions &&
        !!meta.field_permissions?.length) ||
      !!workflow;

    // True only while orm.transition() is persisting this document.
    const isWorkflowTransition =
      mode === "update" &&
      !!workflow &&
      this.workflowTransitionDocs.has(
        this.workflowTransitionKey(meta.name, doc.name),
      );

    await this.run(withChildren || needsStored, async (db) => {
      let storedStatus = 0;
      let stored: Row | null = null;

      let beforeChildren: Row = {};

      if (needsStored) {
        stored = await db.queryOne<Row>(
          `SELECT * FROM ${tableName} WHERE name = $1 FOR UPDATE`,
          [doc.name],
        );

        if (!stored) {
          throw new NotFoundError(meta.name, doc.name);
        }

        // Preserve the original child rows before saveChildren replaces them.
        if (withChildren && shouldAudit) {
          beforeChildren = await this.loadChildren(db, meta, doc.name);
        }

        this.checkDocAccess(meta, ptype, (key) => stored![key]);

        if (mode !== "cancel") {
          const changedFields = meta.fields
            .filter(
              (field) =>
                doc.get(field.fieldname) !== undefined &&
                !this.sameFieldValue(
                  doc.get(field.fieldname),
                  stored![field.fieldname],
                ),
            )
            .map((field) => field.fieldname);
          this.assertFieldWriteAccess(meta, doc, changedFields);
        }

        // ---------------------------------------------------------------
        // WORKFLOW SECURITY GUARDS
        // ---------------------------------------------------------------
        if (mode === "update" && workflow) {
          const definition = workflow.manager.getWorkflow(meta.name);

          if (!definition || !definition.is_active) {
            throw new WorkflowExecutionError(
              `${meta.name} has no active workflow.`,
            );
          }

          const storedState = String(stored[workflow.stateField] ?? "");

          const state = definition.states.find(
            (item) => item.state === storedState,
          );

          // Reject missing or unknown persisted states.
          if (!state) {
            throw new WorkflowExecutionError(
              `${meta.name} ${doc.name} has an invalid workflow state ` +
                `"${storedState}". Check the workflow configuration.`,
            );
          }

          // The workflow engine must be the only way to change state
          // or docstatus. A direct document.update cannot impersonate
          // a workflow transition.
          if (!isWorkflowTransition) {
            // Only the initial, non-final state is editable.
            if (!state.is_initial || state.is_final) {
              throw new WorkflowExecutionError(
                `${meta.name} ${doc.name} is read-only in workflow state ` +
                  `"${storedState}". Reopen the document before editing.`,
              );
            }

            // Do not allow a caller to change workflow_state directly.
            const requestedState = String(doc.get(workflow.stateField) ?? "");

            if (requestedState !== storedState) {
              throw new WorkflowExecutionError(
                `Cannot change "${workflow.stateField}" directly. ` +
                  `Use orm.transition(doc, action).`,
              );
            }

            // Do not allow a caller to change docstatus directly.
            const requestedStatus = Number(doc.docstatus ?? 0);
            const persistedStatus = Number(stored.docstatus ?? 0);

            if (requestedStatus !== persistedStatus) {
              throw new WorkflowExecutionError(
                `Cannot change docstatus directly for ${meta.name} ` +
                  `${doc.name}. Use orm.transition(doc, action).`,
              );
            }
          }

          // Detect inconsistent persisted state/status configuration.
          // Skip this check during a transition because the executor
          // has already selected the target state's status.
          if (
            !isWorkflowTransition &&
            state.doc_status !== undefined &&
            Number(stored.docstatus ?? 0) !== state.doc_status
          ) {
            throw new WorkflowExecutionError(
              `${meta.name} ${doc.name} has docstatus ` +
                `${String(stored.docstatus)} but workflow state ` +
                `"${storedState}" requires docstatus ${state.doc_status}.`,
            );
          }
        }

        // ---------------------------------------------------------------
        // STALE DOCUMENT GUARD
        // ---------------------------------------------------------------
        if (
          this.options.staleCheck &&
          (loadedModified instanceof Date ||
            typeof loadedModified === "string") &&
          toMs(stored["modified"]) !== toMs(loadedModified)
        ) {
          throw new StaleDocumentError(
            `${meta.name} ${doc.name} was modified by ` +
              `${String(stored["modified_by"])} after you loaded it. ` +
              `Reload and try again.`,
          );
        }

        storedStatus = Number(stored["docstatus"] ?? 0);

        // ---------------------------------------------------------------
        // TRADITIONAL SUBMITTABLE DOCUMENT GUARDS
        // Workflow DocTypes use their configured workflow statuses
        // instead of the traditional 0 / 1 / 2 status lifecycle.
        // ---------------------------------------------------------------
        if (submittable && !workflow) {
          if (mode === "submit" && storedStatus !== 0) {
            throw new DocStatusError(`${meta.name} ${doc.name} is not a draft`);
          }

          if (mode === "cancel" && storedStatus !== 1) {
            throw new DocStatusError(
              `${meta.name} ${doc.name} is not submitted`,
            );
          }

          if (mode === "update" && storedStatus === 2) {
            throw new DocStatusError(
              `${meta.name} ${doc.name} is cancelled and cannot be edited`,
            );
          }
        }
      }

      let data: Row;
      let onlyTables: Set<string> | undefined;

      if (mode === "cancel") {
        data = {
          modified: doc.modified,
          modified_by: doc.modified_by,
          docstatus: 2,
        };
      } else {
        data = this.buildUpdateData(doc, meta);

        // Workflow transitions may change docstatus in either direction,
        // e.g. Confirmed (51) -> Draft (0).
        if (isWorkflowTransition && workflow) {
          data["docstatus"] = doc.docstatus;
        }

        if (mode === "submit") {
          data["docstatus"] = 1;
        }

        // Preserve allow_on_submit behavior for traditional submitted
        // documents. Do not apply traditional status rules to workflows.
        if (
          mode === "update" &&
          submittable &&
          !workflow &&
          storedStatus === 1
        ) {
          const allowedFields = new Set(
            meta.fields.filter(allowOnSubmit).map((field) => field.fieldname),
          );

          for (const key of Object.keys(data)) {
            if (
              key !== "modified" &&
              key !== "modified_by" &&
              !allowedFields.has(key)
            ) {
              delete data[key];
            }
          }

          onlyTables = allowedFields;
        }
      }

      // Persist and retrieve the database's final values.
      const qb = new QueryBuilder(tableName)
        .update(data)
        .where("name", "=", doc.name);

      const { sql, params } = qb.build();
      const rows = await db.query<Row>(sql + " RETURNING *", params);

      const row = rows[0];

      if (!row) {
        throw new NotFoundError(meta.name, doc.name);
      }

      this.applyRowToDocument(doc, row);

      // Save child tables in the same transaction, except on cancellation.
      if (withChildren && mode !== "cancel") {
        await this.saveChildren(db, doc, meta, now, onlyTables);
      }

      // Audit update, submit, and cancel in the same transaction as the
      // document write. Include child rows so changes to Table fields are
      // visible in the audit trail as well as parent-column changes.
      if (shouldAudit && stored) {
        const auditMeta = this.registry.get("Audit Log");

        const auditDoc = new Document(auditMeta, {
          owner: user ?? DEFAULT_USER,
          creation: now,
          modified: now,
          modified_by: user ?? DEFAULT_USER,
          docstatus: 0,
        });

        const auditName = await this.generateName(auditMeta, auditDoc, now);
        const afterChildren =
          withChildren && mode !== "cancel"
            ? await this.loadChildren(db, meta, doc.name)
            : beforeChildren;

        await recordAuditLog(db, {
          name: auditName,
          referenceDoctype: meta.name,
          referenceName: doc.name,
          action: mode,
          user: user ?? DEFAULT_USER,
          before: { ...stored, ...beforeChildren },
          after: { ...row, ...afterChildren },
        });
      }
    });

    // Keep in-memory status synchronized for traditional operations.
    if (mode === "submit") {
      doc.docstatus = 1;
    }

    if (mode === "cancel") {
      doc.docstatus = 2;
    }

    doc.markAsClean();

    // Run post-persistence lifecycle hooks.
    if (mode === "update") {
      await doc.afterSave();
      await this.runDocumentEventHook(doc, "after_save");
      await this.runDocumentEventHook(doc, "on_update");
    } else if (mode === "submit") {
      await doc.afterSave();
      await this.runDocumentEventHook(doc, "after_save");
      await this.hook(doc, "onSubmit");
      await this.runDocumentEventHook(doc, "on_submit");
    } else {
      await this.hook(doc, "onCancel");
      await this.runDocumentEventHook(doc, "on_cancel");
    }

    await doc.onChange();

    return doc;
  }

  // ===========================================================================
  // deleteDoc
  // ===========================================================================

  /**
   * @throws {NotFoundError} If the document does not exist.
   * @throws {DocStatusError} If the document is submitted (cancel it first).
   */

  async deleteDoc(doctype: string, name: string): Promise<void> {
    // Include the post-delete lifecycle hook in the same transaction as the
    // locked delete and audit record. A hook failure must roll back deletion.
    if (!this.inTx) {
      return this.transaction((tx) => tx.deleteDoc(doctype, name));
    }

    const meta = this.registry.get(doctype);
    this.assertNotVirtual(meta, "delete from");
    const tableName = toTableName(doctype);
    const user = this.user();
    const now = new Date();
    const shouldAudit = meta.name !== "Audit Log";

    // Read, authorize, run hooks, and delete under the same row lock.
    // This prevents a concurrent submit/update from changing the document
    // after the delete checks have passed.
    const doc = await this.run(true, async (db) => {
      const stored = await db.queryOne<Row>(
        `SELECT * FROM ${tableName} WHERE name = $1 FOR UPDATE`,
        [name],
      );

      if (!stored) {
        throw new NotFoundError(meta.name, name);
      }

      this.checkDocAccess(meta, "read", (key) => stored[key]);
      this.checkDocAccess(meta, "delete", (key) => stored[key]);

      const children = this.hasChildren(meta)
        ? await this.loadChildren(db, meta, name)
        : {};
      const loaded = this.rowToDocument(
        meta,
        this.filterReadableFields(meta, { ...stored, ...children }),
      );

      if (this.isSubmittable(meta) && Number(stored.docstatus ?? 0) === 1) {
        throw new DocStatusError(
          `${doctype} ${name} is submitted. Cancel it before deleting.`,
        );
      }

      // Lifecycle: pre-delete. The parent row remains locked while the
      // controller validates deletion and while child/audit rows are removed.
      await loaded.beforeDelete();
      await this.runDocumentEventHook(loaded, "before_delete");

      const before: Record<string, unknown> = {
        name: loaded.name,
        owner: loaded.owner,
        creation: loaded.creation,
        modified: loaded.modified,
        modified_by: loaded.modified_by,
        docstatus: loaded.docstatus,
      };

      for (const field of meta.fields) {
        const value = loaded.get(field.fieldname);
        if (value !== undefined) {
          before[field.fieldname] = value;
        }
      }

      let auditName: string | undefined;

      if (shouldAudit) {
        const auditMeta = this.registry.get("Audit Log");
        const auditDoc = new Document(auditMeta, {
          owner: user ?? DEFAULT_USER,
          creation: now,
          modified: now,
          modified_by: user ?? DEFAULT_USER,
          docstatus: 0,
        });

        auditName = await this.generateName(auditMeta, auditDoc, now);
      }

      if (this.hasChildren(meta)) {
        for (const field of meta.fields.filter(isTable)) {
          await db.execute(
            `DELETE FROM ${toTableName(opts(field))}
             WHERE parent = $1
               AND parenttype = $2
               AND parentfield = $3`,
            [name, meta.name, field.fieldname],
          );
        }
      }

      const deleted = await db.query<Row>(
        `DELETE FROM ${tableName} WHERE name = $1 RETURNING name`,
        [name],
      );

      if (!deleted[0]) {
        throw new NotFoundError(meta.name, name);
      }

      if (shouldAudit && auditName) {
        await recordAuditLog(db, {
          name: auditName,
          referenceDoctype: meta.name,
          referenceName: name,
          action: "delete",
          user: user ?? DEFAULT_USER,
          before,
        });
      }

      return loaded;
    });

    // Post-delete hooks run after the delete statement but before the outer
    // transaction commits, so failures can still roll back the deletion.
    await doc.afterDelete();
    await this.runDocumentEventHook(doc, "after_delete");
  }

  // ===========================================================================
  // getCount  (count = alias)
  // ===========================================================================

  async getCount(
    doctype: string,
    filters?: Filters,
    orFilters?: Filters,
  ): Promise<number> {
    const meta = this.registry.get(doctype); // validate doctype exists
    this.assertNotVirtual(meta, "count records in");
    const tableName = toTableName(doctype);

    if (isAdvanced({ filters, orFilters }) || this.options.enforcePermissions) {
      const ctx = new Ctx();
      const where = this.buildWhere(
        meta,
        filters,
        orFilters,
        ctx,
        this.permClauses(meta, ctx),
      );
      const joins = [...ctx.joins.values()].join(" ");
      const row = await this.q.queryOne<{ count: string }>(
        `SELECT COUNT(*) AS count FROM ${tableName} t ${joins}${where}`,
        ctx.params,
      );
      return Number(row?.count ?? 0);
    }

    // ----- original code path (unchanged) -----
    const qb = new QueryBuilder(tableName).count();

    if (filters) {
      for (const [key, value] of Object.entries(
        filters as Record<string, unknown>,
      )) {
        qb.where(key, "=", value);
      }
    }

    const { sql, params } = qb.build();
    const row = await this.q.queryOne<{ count: string }>(sql, params);

    return Number(row?.count ?? 0);
  }

  /**
   * Count the rows returned by a list query, including grouped and distinct
   * result sets. Ordinary document counts continue through getCount() so
   * existing callers retain their established behavior.
   */
  async getListCount(doctype: string, options: ListOptions = {}): Promise<number> {
    const hasAggregate = !!options.fields?.some((field) => AGG.test(field.trim()));
    if (!options.groupBy && !options.distinct && !hasAggregate) {
      return this.getCount(doctype, options.filters, options.orFilters);
    }

    const meta = this.registry.get(doctype);
    this.assertNotVirtual(meta, "count records in");

    const ctx = new Ctx();
    const aggAliases = new Set<string>();
    const numeric: string[] = [];
    const fields = options.fields?.length ? options.fields : ["*"];
    const select = fields
      .map((field) => this.selectExpr(meta, field, ctx, aggAliases, numeric))
      .join(", ");
    const where = this.buildWhere(
      meta,
      options.filters,
      options.orFilters,
      ctx,
      this.permClauses(meta, ctx),
    );
    const group = options.groupBy
      ? ` GROUP BY ${options.groupBy
          .split(",")
          .map((field) => this.ref(meta, field.trim(), ctx))
          .join(", ")}`
      : "";
    const joins = [...ctx.joins.values()].join(" ");
    const row = await this.q.queryOne<{ count: string | number }>(
      `SELECT COUNT(*) AS count FROM (SELECT ${options.distinct ? "DISTINCT " : ""}${select} FROM ${toTableName(doctype)} t ${joins}${where}${group}) AS list_count`,
      ctx.params,
    );

    return Number(row?.count ?? 0);
  }

  /** Frappe-style alias of getCount. */
  count(
    doctype: string,
    filters?: Filters,
    orFilters?: Filters,
  ): Promise<number> {
    return this.getCount(doctype, filters, orFilters);
  }

  // ===========================================================================
  // getValue
  // ===========================================================================

  async getValue(
    doctype: string,
    nameOrFilters: string | Filters,
    fieldname: string | string[],
  ): Promise<unknown> {
    const meta = this.registry.get(doctype);
    this.assertNotVirtual(meta, "read from");

    if (
      typeof nameOrFilters === "string" &&
      typeof fieldname === "string" &&
      !this.options.enforcePermissions &&
      (!this.options.enforceFieldPermissions || !meta.field_permissions?.length)
    ) {
      const meta = this.registry.get(doctype);
      this.assertNotVirtual(meta, "read from");
      const tableName = toTableName(doctype);
      const row = await this.q.queryOne<Row>(
        `SELECT ${this.safeColumn(fieldname)} FROM ${tableName} WHERE name = $1`,
        [nameOrFilters],
      );

      if (!row) {
        return undefined;
      }

      return row[fieldname];
    }

    const filters =
      typeof nameOrFilters === "string"
        ? { name: nameOrFilters }
        : nameOrFilters;
    const fields = Array.isArray(fieldname) ? fieldname : [fieldname];
    const [row] = await this.queryRows(doctype, { filters, fields, limit: 1 });
    if (!row) return undefined;
    return Array.isArray(fieldname) ? row : row[fieldname];
  }

  // ===========================================================================
  // setValue
  // ===========================================================================

  /**
   * Set a single field (as before) or several via a dict. Updates `modified`
   * (and `modified_by` when a session exists). No hooks or validation.
   */

  async setValue(
    doctype: string,
    name: string,
    fieldname: string | Row,
    value?: unknown,
  ): Promise<void> {
    const meta = this.registry.get(doctype);
    this.assertNotVirtual(meta, "update");
    const tableName = toTableName(doctype);
    const now = new Date();
    const user = this.user();

    const updates: Row =
      typeof fieldname === "string" ? { [fieldname]: value } : fieldname;

    const cols = Object.keys(updates);

    if (cols.length === 0) {
      return;
    }

    const protectedFields = new Set([
      "name",
      "owner",
      "creation",
      "modified",
      "modified_by",
      "idx",
      "parent",
      "parenttype",
      "parentfield",
    ]);

    const writableColumns = new Set(
      meta.fields.filter(hasColumn).map((field) => field.fieldname),
    );

    for (const col of cols) {
      if (protectedFields.has(col)) {
        throw new ValidationError(
          `Cannot change framework-managed field "${meta.name}.${col}" with setValue().`,
        );
      }

      if (!writableColumns.has(col)) {
        throw new ValidationError(
          `Cannot set unknown or non-column field "${meta.name}.${col}" with setValue().`,
        );
      }
    }

    if (this.options.enforceFieldPermissions && meta.field_permissions?.length) {
      const stored = await this.q.queryOne<Row>(
        `SELECT * FROM ${tableName} WHERE name = $1`,
        [name],
      );

      if (!stored) {
        throw new NotFoundError(meta.name, name);
      }

      this.checkDocAccess(meta, "write", (key) => stored[key]);
      const permissionDoc = this.rowToDocument(meta, { ...stored, ...updates });
      this.assertFieldWriteAccess(meta, permissionDoc, cols);
    } else {
      await this.assertDocAccess(meta, name, "write");
    }

    if (cols.includes("docstatus")) {
      throw new DocStatusError(
        `Cannot change docstatus through setValue(). ` +
          `Use submit(), cancel() or a workflow transition.`,
      );
    }

    // Workflow states must be changed using transition().
    const workflow = this.workflowComponents(meta);

    if (workflow && cols.includes(workflow.stateField)) {
      throw new WorkflowExecutionError(
        `Cannot change "${workflow.stateField}" through setValue(). ` +
          `Use orm.transition(doc, action).`,
      );
    }

    if (typeof fieldname === "string" && !user) {
      await this.q.execute(
        `UPDATE ${tableName} SET ${this.safeColumn(fieldname)} = $1, modified = $2 WHERE name = $3`,
        [value, now, name],
      );
      return;
    }

    const sets = cols.map((col, index) => `${ident(col)} = $${index + 1}`);
    const params: unknown[] = cols.map((col) => updates[col]);

    let n = cols.length;

    sets.push(`modified = $${++n}`);
    params.push(now);

    if (user) {
      sets.push(`modified_by = $${++n}`);
      params.push(user);
    }

    params.push(name);

    await this.q.execute(
      `UPDATE ${tableName} SET ${sets.join(", ")} WHERE name = $${n + 1}`,
      params,
    );
  }

  // ===========================================================================
  // exists
  // ===========================================================================

  async exists(
    doctype: string,
    nameOrFilters: string | Filters,
  ): Promise<boolean> {
    const meta = this.registry.get(doctype);
    this.assertNotVirtual(meta, "check existence in");

    if (typeof nameOrFilters === "string" && !this.options.enforcePermissions) {
      const tableName = toTableName(doctype);
      const row = await this.q.queryOne<{ name: string }>(
        `SELECT name FROM ${tableName} WHERE name = $1`,
        [nameOrFilters],
      );
      return row !== null;
    }

    const filters =
      typeof nameOrFilters === "string"
        ? { name: nameOrFilters }
        : nameOrFilters;
    const rows = await this.queryRows(doctype, {
      filters,
      fields: ["name"],
      limit: 1,
    });
    return rows.length > 0;
  }

  // ===========================================================================
  // Session + permissions
  // ===========================================================================

  private session(): SessionContext | undefined {
    return (this.options.getSession ?? getSession)();
  }

  private user(): string | undefined {
    return this.session()?.user;
  }

  /** Resolve what the current session may do. Throws PermissionError when denied. */
  private access(
    meta: DocTypeDefinition,
    ptype: PType,
  ): { bypass: boolean; ownerOnly: boolean; s?: SessionContext } {
    if (!this.options.enforcePermissions)
      return { bypass: true, ownerOnly: false };
    const s = this.session();
    if (!s)
      throw new PermissionError(`No session: cannot ${ptype} ${meta.name}`);
    if (s.user === "Administrator")
      return { bypass: true, ownerOnly: false, s };

    const rules = (
      (meta as { permissions?: PermRule[] }).permissions ?? []
    ).filter((r) => r[ptype] && s.roles.includes(r.role));
    if (rules.length === 0) {
      throw new PermissionError(
        `${s.user} has no ${ptype} permission on ${meta.name}`,
      );
    }
    return { bypass: false, ownerOnly: rules.every((r) => r.if_owner), s };
  }

  /** Per-document check: if_owner rules + user permissions on Link values. */
  private checkDocAccess(
    meta: DocTypeDefinition,
    ptype: PType,
    get: (k: string) => unknown,
  ): void {
    const a = this.access(meta, ptype);
    if (a.bypass) return;
    if (a.ownerOnly && get("owner") !== a.s!.user) {
      throw new PermissionError(
        `${a.s!.user} can only ${ptype} their own ${meta.name}`,
      );
    }
    this.checkUserPerms(meta, a.s, get);
  }

  private checkUserPerms(
    meta: DocTypeDefinition,
    s: SessionContext | undefined,
    get: (k: string) => unknown,
  ): void {
    if (!this.options.enforcePermissions || !s || s.user === "Administrator")
      return;
    const up = s.userPermissions;
    if (!up) return;

    const own = up[meta.name];
    const nm = get("name");
    if (own && nm !== undefined && nm !== "" && !own.includes(String(nm))) {
      throw new PermissionError(
        `${s.user} is not permitted to access ${meta.name} ${String(nm)}`,
      );
    }
    for (const f of meta.fields) {
      const type = ftype(f);
      if (type !== "Link" && type !== "DynamicLink") continue;
      // A Dynamic Link stores its target DocType in the field named by
      // `options`; apply the same user-permission rule as a static Link once
      // that target is known.
      const target = type === "Link" ? opts(f) : get(opts(f));
      if (typeof target !== "string" || target.length === 0) continue;
      const allowed = up[target];
      const v = get(f.fieldname);
      if (
        allowed &&
        v !== undefined &&
        v !== null &&
        v !== "" &&
        !allowed.includes(String(v))
      ) {
        throw new PermissionError(
          `${s.user} is not permitted to use ${target} ${String(v)}`,
        );
      }
    }
  }

  /** SQL conditions that restrict list queries to what the session may read. */
  private permClauses(meta: DocTypeDefinition, ctx: Ctx): string[] {
    const a = this.access(meta, "read");
    if (a.bypass) return [];
    const s = a.s!;
    const out: string[] = [];
    if (a.ownerOnly) out.push(`t."owner" = ${ctx.p(s.user)}`);
    const up = s.userPermissions ?? {};
    const own = up[meta.name];
    if (own) out.push(`t."name" = ANY(${ctx.p(own)})`);
    for (const f of meta.fields) {
      const type = ftype(f);
      if (type === "Link") {
        const allowed = up[opts(f)];
        if (!allowed) continue;
        const col = `t.${ident(f.fieldname)}`;
        out.push(`(${col} = ANY(${ctx.p(allowed)}) OR ${col} IS NULL)`);
        continue;
      }

      if (type === "DynamicLink") {
        const targetField = opts(f);
        if (!targetField) continue;

        const targetCol = `t.${ident(targetField)}`;
        const valueCol = `t.${ident(f.fieldname)}`;
        // A dynamic target can name any DocType. Restrict rows for each
        // target that has a user-permission list; leave other targets alone,
        // matching the behavior of static Links without a configured list.
        for (const [target, allowed] of Object.entries(up)) {
          out.push(
            `(${targetCol} IS DISTINCT FROM ${ctx.p(target)} OR ` +
              `${valueCol} = ANY(${ctx.p(allowed)}) OR ${valueCol} IS NULL)`,
          );
        }
      }
    }
    return out;
  }

  private async assertDocAccess(
    meta: DocTypeDefinition,
    name: string,
    ptype: PType,
  ): Promise<void> {
    const a = this.access(meta, ptype);
    if (a.bypass) return;
    const row = await this.q.queryOne<Row>(
      `SELECT * FROM ${toTableName(meta.name)} WHERE name = $1`,
      [name],
    );
    if (!row) throw new NotFoundError(meta.name, name);
    this.checkDocAccess(meta, ptype, (k) => row[k]);
  }

  private docGetter(doc: Document): (k: string) => unknown {
    return (k) =>
      k === "owner" ? doc.owner : k === "name" ? doc.name : doc.get(k);
  }

  // ===========================================================================
  // Naming
  // ===========================================================================

  private async nextSeries(pattern: string, now: Date): Promise<string> {
    const match = pattern.match(/^(.*?)(#+)$/);

    if (!match) {
      throw new ValidationError(`Invalid naming series: ${pattern}`);
    }

    const template = match[1];
    const hashes = match[2];

    if (template === undefined || hashes === undefined) {
      throw new ValidationError(`Invalid naming series: ${pattern}`);
    }

    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(now)
      .reduce<Record<string, string>>((result, part) => {
        if (part.type !== "literal") result[part.type] = part.value;
        return result;
      }, {});

    const yearValue = parts.year;
    const monthValue = parts.month;
    const dayValue = parts.day;

    if (!yearValue || !monthValue || !dayValue) {
      throw new Error("Failed to resolve date for naming series");
    }

    const year = Number(yearValue);
    const month = Number(monthValue);

    const financialYear = month >= 4 ? year : year - 1;
    const financialMonth = month >= 4 ? month - 3 : month + 9;

    const tokens: Record<string, string> = {
      YYYY: String(year),
      YY: String(year).slice(-2),
      MM: monthValue,
      DD: dayValue,
      FYY: String(financialYear).slice(-2),
      FMM: pad2(financialMonth),
    };

    const prefix = template.replace(
      /FYY|FMM|YYYY|YY|MM|DD/g,
      (token) => tokens[token]!,
    );

    // Use the active query connection. Running DDL through this.db here
    // would acquire a second pool connection and can deadlock when the pool
    // has only one connection and this method is already inside a transaction.
    await this.q.execute(
      "CREATE TABLE IF NOT EXISTS nodra_series (name TEXT PRIMARY KEY, counter BIGINT NOT NULL DEFAULT 0)",
    );

    const rows = await this.q.query<{ counter: string | number }>(
      `INSERT INTO nodra_series (name, counter)
     VALUES ($1, 1)
     ON CONFLICT (name)
     DO UPDATE SET counter = nodra_series.counter + 1
     RETURNING counter`,
      [prefix],
    );

    if (!rows[0]) {
      throw new Error(`Failed to generate naming series for "${prefix}"`);
    }

    return prefix + String(rows[0].counter).padStart(hashes.length, "0");
  }

  /**
   * Legacy naming (doctypes without `autoname`).
   */
  private async generateName(
    meta: DocTypeDefinition,
    doc: Document,
    now: Date,
  ): Promise<string> {
    switch (meta.naming_rule) {
      case "field": {
        const field = meta.naming_field;

        if (!field) {
          throw new ValidationError(
            `DocType "${meta.name}": naming_field is required`,
          );
        }

        const value = doc.get(field);

        if (typeof value !== "string" || !value.trim()) {
          throw new ValidationError(
            `DocType "${meta.name}": field "${field}" is required for naming`,
          );
        }

        return value.trim();
      }

      case "hash":
        return generateHash(10);

      case "series":
        if (!meta.naming_series) {
          throw new ValidationError(
            `DocType "${meta.name}": naming_series is required`,
          );
        }

        return this.nextSeries(meta.naming_series, now);

      case "autoincrement":
        return this.nextCounter(`__AUTO__:${meta.name}`);
    }
  }

  /**Next Counter */
  private async nextCounter(key: string): Promise<string> {
    // Keep table creation on the current connection for transaction safety.
    await this.q.execute(
      `CREATE TABLE IF NOT EXISTS nodra_series (
        name TEXT PRIMARY KEY,
        counter BIGINT NOT NULL DEFAULT 0
      )`,
    );

    const rows = await this.q.query<{ counter: string | number }>(
      `INSERT INTO nodra_series (name, counter)
     VALUES ($1, 1)
     ON CONFLICT (name)
     DO UPDATE SET counter = nodra_series.counter + 1
     RETURNING counter`,
      [key],
    );

    if (!rows[0]) {
      throw new Error(`Failed to generate counter for "${key}"`);
    }

    return String(rows[0].counter);
  }

  // ===========================================================================
  // Data builders (original)
  // ===========================================================================

  private buildInsertData(doc: Document, meta: DocTypeDefinition): Row {
    const data: Row = {
      name: doc.name,
      owner: doc.owner,
      creation: doc.creation,
      modified: doc.modified,
      modified_by: doc.modified_by,
      docstatus: doc.docstatus,
      idx: doc.idx,
    };

    // Add custom field values
    for (const field of meta.fields) {
      if (this.options.childTables && isTable(field)) continue; // stored in child tables
      const value = doc.get(field.fieldname);
      if (value !== undefined) {
        data[field.fieldname] = value;
      }
    }

    return data;
  }

  private buildUpdateData(doc: Document, meta: DocTypeDefinition): Row {
    const data: Row = {
      modified: doc.modified,
      modified_by: doc.modified_by,
    };

    // Include all custom fields that have values
    for (const field of meta.fields) {
      if (this.options.childTables && isTable(field)) continue; // stored in child tables
      const value = doc.get(field.fieldname);
      if (value !== undefined) {
        data[field.fieldname] = value;
      }
    }

    return data;
  }

  private assertNotVirtual(meta: DocTypeDefinition, operation: string): void {
    if (meta.is_virtual) {
      throw new Error(
        `Cannot ${operation} virtual DocType "${meta.name}": ` +
          `no data provider is configured`,
      );
    }
  }

  private rowToDocument(
    meta: DocTypeDefinition,
    row: Row,
    children: Row = {},
  ): Document {
    const data: Row = {
      ...row,
      ...children,
      _isNew: false,
    };

    // PostgreSQL NUMERIC values may arrive as strings.
    // The framework validator expects JS numbers for numeric fields.
    for (const field of meta.fields) {
      if (
        field.fieldtype !== "Int" &&
        field.fieldtype !== "Float" &&
        field.fieldtype !== "Currency"
      ) {
        continue;
      }

      const value = data[field.fieldname];

      if (typeof value !== "string" || value.trim() === "") {
        continue;
      }

      const numberValue = Number(value);

      // Leave invalid values unchanged so validation can reject them.
      if (Number.isFinite(numberValue)) {
        data[field.fieldname] = numberValue;
      }
    }

    const doc =
      this.options.documentFactory?.(meta, data) ?? new Document(meta, data);
    doc.markAsClean();

    return doc;
  }

  /** Remove unreadable custom fields from ORM results when enforcement is enabled. */
  private filterReadableFields(meta: DocTypeDefinition, source: Row): Row {
    if (
      !this.options.enforceFieldPermissions ||
      !meta.field_permissions?.length
    ) {
      return source;
    }

    const user = this.fieldPermissionUser(meta);
    const result: Row = { ...source };
    const standardFields = new Set([
      "name",
      "owner",
      "creation",
      "modified",
      "modified_by",
      "docstatus",
      "idx",
    ]);

    for (const field of meta.fields) {
      if (standardFields.has(field.fieldname)) continue;
      if (
        Object.prototype.hasOwnProperty.call(result, field.fieldname) &&
        !hasFieldPermission(meta, field.fieldname, "read", user, result)
      ) {
        delete result[field.fieldname];
        continue;
      }

      // Child rows are separate DocTypes and use their own field rules.
      if (isTable(field) && Array.isArray(result[field.fieldname])) {
        const childMeta = this.registry.get(opts(field));
        result[field.fieldname] = (result[field.fieldname] as Row[]).map(
          (child) => this.filterReadableFields(childMeta, child),
        );
      }
    }

    return result;
  }

  private fieldPermissionUser(meta: DocTypeDefinition): UserContext {
    const session = this.session();
    if (!session) {
      throw new PermissionError(
        `No session: cannot enforce field permissions for ${meta.name}`,
      );
    }

    return {
      email: session.user,
      roles:
        session.user === "Administrator" &&
        !session.roles.includes("Administrator")
          ? [...session.roles, "Administrator"]
          : session.roles,
    };
  }

  private assertFieldWriteAccess(
    meta: DocTypeDefinition,
    doc: Document,
    fieldnames: string[],
  ): void {
    if (
      !this.options.enforceFieldPermissions ||
      !meta.field_permissions?.length ||
      fieldnames.length === 0
    ) {
      return;
    }

    const user = this.fieldPermissionUser(meta);
    const values = doc.getData();
    for (const fieldname of fieldnames) {
      if (!hasFieldPermission(meta, fieldname, "write", user, values)) {
        throw new PermissionError(
          `${user.email} is not permitted to write ${meta.name}.${fieldname}`,
        );
      }
    }
  }

  private sameFieldValue(left: unknown, right: unknown): boolean {
    if (Object.is(left, right)) return true;
    if (left === undefined || right === undefined) return false;
    try {
      return JSON.stringify(left) === JSON.stringify(right);
    } catch {
      return false;
    }
  }

  private applyRowToDocument(doc: Document, row: Row): void {
    for (const [key, value] of Object.entries(row)) {
      doc.set(key, value);
    }
  }

  /** Reject anything that is not a plain column name (closes SQL injection in get/setValue). */
  private safeColumn(name: string): string {
    if (!IDENT.test(name)) throw new Error(`Invalid field name: ${name}`);
    return name; // unchanged from original: interpolated as-is
  }

  private async hook(doc: Document, name: string): Promise<void> {
    const fn = (doc as unknown as Record<string, unknown>)[name];
    if (typeof fn === "function") await (fn as () => Promise<void>).call(doc);
  }

  /**
   * Execute configured application hooks and apply supported field mutations
   * back to the live Document instance.
   */
  private async runDocumentEventHook(doc: Document, event: string): Promise<void> {
    const handler = this.options.documentEventHooks;
    if (!handler) return;

    const data = doc.getData();
    await handler(doc.doctype, event, data);

    const meta = this.registry.get(doc.doctype);
    const allowed = new Set([
      "owner",
      "creation",
      "modified",
      "modified_by",
      "docstatus",
      "idx",
      ...meta.fields.map((field) => field.fieldname),
    ]);

    for (const [fieldname, value] of Object.entries(data)) {
      if (allowed.has(fieldname)) {
        doc.set(fieldname, value);
      }
    }
  }

  private isSubmittable(meta: DocTypeDefinition): boolean {
    return !!(meta as { is_submittable?: boolean | number }).is_submittable;
  }

  // ===========================================================================
  // Query compiler (advanced filters, joins, aggregates, permissions)
  // ===========================================================================

  private async queryRows(doctype: string, o: ListOptions): Promise<Row[]> {
    const meta = this.registry.get(doctype);
    this.assertNotVirtual(meta, "query");
    const ctx = new Ctx();
    const aggAliases = new Set<string>();
    const numeric: string[] = [];

    const select = (o.fields?.length ? o.fields : ["*"])
      .map((f) => this.selectExpr(meta, f, ctx, aggAliases, numeric))
      .join(", ");
    const where = this.buildWhere(
      meta,
      o.filters,
      o.orFilters,
      ctx,
      this.permClauses(meta, ctx),
    );
    const group = o.groupBy
      ? ` GROUP BY ${o.groupBy
          .split(",")
          .map((s) => this.ref(meta, s.trim(), ctx))
          .join(", ")}`
      : "";
    let order = this.buildOrder(meta, o.orderBy, ctx, aggAliases);
    const hasAggregate = !!o.fields?.some((field) => AGG.test(field.trim()));
    // Add a unique tie-breaker for paginated document lists only. Grouped,
    // distinct and aggregate queries must retain their exact result semantics.
    if (
      (o.limit !== undefined || o.offset !== undefined) &&
      !o.groupBy &&
      !o.distinct &&
      !hasAggregate
    ) {
      const ordersByName = (o.orderBy ?? "")
        .split(",")
        .some((part) => part.trim().split(/\s+/)[0] === "name");
      if (!ordersByName) {
        order = order ? `${order}, t.name ASC` : " ORDER BY t.name ASC";
      }
    }
    const joins = [...ctx.joins.values()].join(" ");

    let tail = "";
    if (o.limit !== undefined) tail += ` LIMIT ${this.int(o.limit)}`;
    if (o.offset !== undefined) tail += ` OFFSET ${this.int(o.offset)}`;

    const rows = await this.q.query<Row>(
      `SELECT ${o.distinct ? "DISTINCT " : ""}${select} FROM ${toTableName(doctype)} t ${joins}${where}${group}${order}${tail}`,
      ctx.params,
    );

    if (numeric.length) {
      for (const r of rows) {
        for (const k of numeric)
          if (r[k] !== null && r[k] !== undefined) r[k] = Number(r[k]);
      }
    }
    return rows.map((row) => this.filterReadableFields(meta, row));
  }

  /** "name" | "link.col" | "*" | "sum(amount) as total" | "count(*)" | "count(distinct member)" */
  private selectExpr(
    meta: DocTypeDefinition,
    f: string,
    ctx: Ctx,
    aggAliases: Set<string>,
    numeric: string[],
  ): string {
    if (f === "*") return "t.*";
    const m = AGG.exec(f.trim());
    if (!m) return `${this.ref(meta, f, ctx)} AS "${f}"`;

    const fn = m[1]!.toLowerCase();
    const distinct = m[2] ? "DISTINCT " : "";
    const arg = m[3]!;
    if (arg === "*" && (fn !== "count" || distinct))
      throw new Error(`Invalid aggregate: ${f}`);
    const inner = arg === "*" ? "*" : this.ref(meta, arg, ctx);
    const alias =
      m[4] ?? `${fn}_${arg === "*" ? "all" : arg.replace(/\./g, "_")}`;

    aggAliases.add(alias);
    if (fn === "count" || fn === "sum" || fn === "avg") numeric.push(alias); // pg returns these as strings
    return `${fn.toUpperCase()}(${distinct}${inner}) AS "${alias}"`;
  }

  private buildWhere(
    meta: DocTypeDefinition,
    filters: Filters | undefined,
    orFilters: Filters | undefined,
    ctx: Ctx,
    extra: string[] = [],
  ): string {
    const parts = normalize(filters).map((c) => this.compileCond(meta, c, ctx));
    const or = normalize(orFilters).map((c) => this.compileCond(meta, c, ctx));
    if (or.length) parts.push(`(${or.join(" OR ")})`);
    parts.push(...extra);
    return parts.length ? ` WHERE ${parts.join(" AND ")}` : "";
  }

  private buildOrder(
    meta: DocTypeDefinition,
    orderBy: string | undefined,
    ctx: Ctx,
    aggAliases: Set<string>,
  ): string {
    if (!orderBy) return "";
    const parts = orderBy
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const tokens = s.split(/\s+/);
        if (tokens.length > 2) {
          throw new Error(`Invalid orderBy expression: ${s}`);
        }
        const [path, dir] = tokens as [string, string?];
        if (dir !== undefined && !["asc", "desc"].includes(dir.toLowerCase())) {
          throw new Error(`Invalid orderBy direction: ${dir}`);
        }
        const col = aggAliases.has(path)
          ? `"${path}"`
          : this.ref(meta, path, ctx);
        return `${col} ${dir?.toLowerCase() === "desc" ? "DESC" : "ASC"}`;
      });
    return parts.length ? ` ORDER BY ${parts.join(", ")}` : "";
  }

  private compileCond(meta: DocTypeDefinition, c: Cond, ctx: Ctx): string {
    let childField: Field | undefined;
    let column = c.field;

    if (c.doctype && c.doctype !== meta.name) {
      childField = meta.fields.find((f) => isTable(f) && opts(f) === c.doctype);
      if (!childField)
        throw new Error(`${c.doctype} is not a child table of ${meta.name}`);
    } else if (c.field.includes(".")) {
      const parts = c.field.split(".");
      const f = meta.fields.find((x) => x.fieldname === parts[0]);
      if (f && isTable(f)) {
        if (parts.length !== 2)
          throw new Error(
            `Child table filters support "table.column" only: ${c.field}`,
          );
        childField = f;
        column = parts[1]!;
      }
    }

    if (childField) {
      const child = this.registry.get(opts(childField));
      const inner = this.op(`c.${ident(column)}`, c.op, c.value, ctx);
      return (
        `EXISTS (SELECT 1 FROM ${toTableName(child.name)} c WHERE c.parent = t.name ` +
        `AND c.parentfield = ${ctx.p(childField.fieldname)} AND ${inner})`
      );
    }
    return this.op(this.ref(meta, c.field, ctx), c.op, c.value, ctx);
  }

  /**
   * Column reference. "link.column" or "link.link.link.column" adds one LEFT JOIN
   * per Link hop (e.g. "member.group.branch.branch_name" on Loan).
   */
  private ref(meta: DocTypeDefinition, path: string, ctx: Ctx): string {
    const parts = path.split(".");
    if (parts.length === 1) return `t.${ident(path)}`;

    let curMeta = meta;
    let curAlias = "t";
    const walked: string[] = [];
    for (const head of parts.slice(0, -1)) {
      const f = curMeta.fields.find((x) => x.fieldname === head);
      if (!f || ftype(f) !== "Link")
        throw new Error(`"${head}" is not a Link field of ${curMeta.name}`);
      const target = this.registry.get(opts(f));
      walked.push(head);
      const alias = `j_${walked.join("_")}`;
      if (!ctx.joins.has(alias)) {
        ctx.joins.set(
          alias,
          `LEFT JOIN ${toTableName(target.name)} ${alias} ON ${alias}.name = ${curAlias}.${ident(head)}`,
        );
      }
      curMeta = target;
      curAlias = alias;
    }
    return `${curAlias}.${ident(parts[parts.length - 1]!)}`;
  }

  private op(expr: string, op: Operator, v: unknown, ctx: Ctx): string {
    switch (op) {
      case "=":
        return v === null ? `${expr} IS NULL` : `${expr} = ${ctx.p(v)}`;
      case "!=":
        return v === null ? `${expr} IS NOT NULL` : `${expr} <> ${ctx.p(v)}`;
      case ">":
      case ">=":
      case "<":
      case "<=":
        return `${expr} ${op} ${ctx.p(v)}`;
      case "like":
        return `${expr} ILIKE ${ctx.p(v)}`;
      case "not like":
        return `${expr} NOT ILIKE ${ctx.p(v)}`;
      case "in":
      case "not in": {
        const arr = Array.isArray(v)
          ? v
          : String(v)
              .split(",")
              .map((s) => s.trim());
        if (arr.length === 0) return op === "in" ? "FALSE" : "TRUE";
        return op === "in"
          ? `${expr} = ANY(${ctx.p(arr)})`
          : `${expr} <> ALL(${ctx.p(arr)})`;
      }
      case "between": {
        if (!Array.isArray(v) || v.length !== 2)
          throw new Error("between needs [from, to]");
        return `${expr} BETWEEN ${ctx.p(v[0])} AND ${ctx.p(v[1])}`;
      }
      case "is":
        return String(v).toLowerCase() === "set"
          ? `(${expr} IS NOT NULL AND ${expr}::text <> '')`
          : `(${expr} IS NULL OR ${expr}::text = '')`;
      default:
        throw new Error(`Unsupported operator: ${op as string}`);
    }
  }

  private int(n: number): number {
    if (!Number.isInteger(n) || n < 0) throw new Error(`Invalid number: ${n}`);
    return n;
  }

  // ===========================================================================
  // Child tables, link validation, transactions (opt-in)
  // ===========================================================================

  private hasChildren(meta: DocTypeDefinition): boolean {
    return !!this.options.childTables && meta.fields.some(isTable);
  }

  private async loadChildren(
    db: Queryable,
    meta: DocTypeDefinition,
    name: string,
  ): Promise<Row> {
    const out: Row = {};
    for (const f of meta.fields.filter(isTable)) {
      out[f.fieldname] = await db.query<Row>(
        `SELECT * FROM ${toTableName(opts(f))} WHERE parent = $1 AND parenttype = $2 AND parentfield = $3 ORDER BY idx`,
        [name, meta.name, f.fieldname],
      );
    }
    return out;
  }

  /** Replace child rows for every Table field present on the document. */
  private async saveChildren(
    db: Queryable,
    doc: Document,
    meta: DocTypeDefinition,
    now: Date,
    only?: Set<string>,
  ): Promise<void> {
    for (const field of meta.fields.filter(isTable)) {
      if (only && !only.has(field.fieldname)) continue;
      const rows = doc.get(field.fieldname) as Row[] | undefined;
      if (rows === undefined) continue; // not loaded/touched: leave existing rows alone

      const child = this.registry.get(opts(field));
      const table = toTableName(child.name);
      await db.execute(
        `DELETE FROM ${table} WHERE parent = $1 AND parenttype = $2 AND parentfield = $3`,
        [doc.name, meta.name, field.fieldname],
      );

      if (rows.length === 0) continue;

      // Preserve the previous per-row default semantics while combining rows
      // into multi-value INSERT statements. DEFAULT is used for fields omitted
      // from an individual child row, rather than coercing them to NULL.
      const base: Row = {
        name: "",
        parent: doc.name,
        parenttype: meta.name,
        parentfield: field.fieldname,
        idx: 0,
        owner: doc.owner,
        creation: now,
        modified: now,
        modified_by: doc.modified_by,
        docstatus: 0,
      };
      const childFields = child.fields.filter(hasColumn);
      const columns = [
        ...Object.keys(base),
        ...childFields
          .map((childField) => childField.fieldname)
          .filter((fieldname) => !Object.prototype.hasOwnProperty.call(base, fieldname)),
      ];

      const values = rows.map((row, index) => {
        const data: Row = {
          ...base,
          name: (row["name"] as string) || generateHash(10),
          idx: index + 1,
        };
        for (const childField of childFields) {
          if (row[childField.fieldname] !== undefined) {
            data[childField.fieldname] = row[childField.fieldname];
          }
        }
        return data;
      });

      // PostgreSQL supports at most 65,535 bind parameters per statement.
      // Leave headroom for driver/protocol variations and large child schemas.
      const batchSize = Math.max(1, Math.floor(60_000 / columns.length));
      for (let offset = 0; offset < values.length; offset += batchSize) {
        const batch = values.slice(offset, offset + batchSize);
        const params: unknown[] = [];
        const tuples = batch.map((data) => {
          const cells = columns.map((column) => {
            if (!Object.prototype.hasOwnProperty.call(data, column)) {
              return "DEFAULT";
            }
            params.push(data[column]);
            return `$${params.length}`;
          });
          return `(${cells.join(", ")})`;
        });

        await db.query(
          `INSERT INTO ${table} (${columns.map(ident).join(", ")}) VALUES ${tuples.join(", ")}`,
          params,
        );
      }
    }
  }

  /** Link / Dynamic Link existence check, batched by target DocType. */
  private async validateLinks(
    doc: Document,
    meta: DocTypeDefinition,
  ): Promise<void> {
    const valuesByTarget = new Map<
      string,
      Array<{ fieldname: string; value: string }>
    >();

    for (const field of meta.fields) {
      const rawValue = doc.get(field.fieldname);
      if (rawValue === undefined || rawValue === null || rawValue === "") {
        continue;
      }

      let target: string | undefined;
      if (ftype(field) === "Link") {
        target = opts(field);
      } else if (ftype(field) === "DynamicLink") {
        const dynamicTarget = doc.get(opts(field));
        target =
          typeof dynamicTarget === "string" && dynamicTarget.trim()
            ? dynamicTarget
            : undefined;
      }

      if (!target) continue;

      const entries = valuesByTarget.get(target) ?? [];
      entries.push({ fieldname: field.fieldname, value: String(rawValue) });
      valuesByTarget.set(target, entries);
    }

    // One indexed lookup per target DocType, regardless of how many Link
    // fields point to it. Use this.q so validation stays on the active
    // transaction connection and observes the same database snapshot.
    for (const [target, entries] of valuesByTarget) {
      const requestedNames = [...new Set(entries.map((entry) => entry.value))];
      const rows = await this.q.query<{ name: string }>(
        `SELECT name FROM ${toTableName(target)} WHERE name = ANY($1)`,
        [requestedNames],
      );
      const foundNames = new Set(rows.map((row) => row.name));

      for (const entry of entries) {
        if (!foundNames.has(entry.value)) {
          throw new Error(
            `Could not find ${entry.fieldname}: ${target} ${entry.value}`,
          );
        }
      }
    }
  }

  /**
   * Runs `fn` inside withTransaction (BEGIN/COMMIT/ROLLBACK on one pooled client)
   * when `transactional` is true; otherwise directly on the pool, exactly as before.
   */
  private async run<T>(
    transactional: boolean,
    fn: (db: Queryable) => Promise<T>,
  ): Promise<T> {
    if (this.inTx || !transactional) return fn(this.q); // already in (or no need for) a transaction
    return withTransaction(this.db, fn);
  }

  /**
   * Workflow Components
   */

  private workflowComponents(meta: DocTypeDefinition) {
    const definition = toWorkflowDefinition(meta);

    if (!definition) {
      return undefined;
    }

    const manager = new WorkflowManager();
    manager.registerWorkflow(definition);

    return {
      manager,
      executor: new WorkflowExecutor(manager),
      stateField: definition.workflow_state_field || "workflow_state",
    };
  }

  private workflowTransitionKey(doctype: string, name: string): string {
    return `${doctype}:${name}`;
  }
}
