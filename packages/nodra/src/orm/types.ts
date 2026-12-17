/**
 * Public configuration and query types for the ORM.
 *
 * Kept separate from persistence implementation so consumers can import
 * stable ORM contracts without depending on the CRUD implementation.
 */

import type { DocTypeDefinition } from "../core/doctype/schema";
import type { Document } from "../core/document/document";
import type { WorkflowActionHooks } from "./workflow-hooks";
import type { SessionContext } from "./session-context";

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

