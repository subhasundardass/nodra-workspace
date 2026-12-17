import { describe, expect, it, vi } from "vitest";
import type { Database } from "../database/connection";
import { Document } from "../core/document/document";
import { DocTypeRegistry } from "../core/doctype/registry";
import type { DocTypeDefinition } from "../core/doctype/schema";
import { ORM } from "./crud";
import { ChildTableRepository } from "./child-table/repository";
import { LinkValidator } from "./links/link-validator";
import type { ORMOptions } from "./crud";

function createMeta(): DocTypeDefinition {
  return {
    name: "Audit Log",
    module: "Core",
    naming_rule: "field",
    naming_field: "name",
    is_submittable: false,
    is_child: false,
    is_single: false,
    is_tree: false,
    is_virtual: false,
    fields: [
      { fieldname: "action", fieldtype: "Data", label: "Action" },
    ],
    permissions: [],
  };
}

function createOrm(
  meta: DocTypeDefinition = createMeta(),
  options: ORMOptions = {},
) {
  const statements: string[] = [];
  const client = {
    query: vi.fn(async (sql: string, _params?: unknown[]) => {
      statements.push(sql);
      return {
        rows: sql.includes("INSERT INTO nodra_series")
          ? [{ counter: 1 }]
          : [],
        rowCount: 0,
      };
    }),
    release: vi.fn(),
  };
  const pool = {
    connect: vi.fn().mockResolvedValue(client),
  };
  const db = {
    getPool: () => pool,
  } as unknown as Database;
  const registry = new DocTypeRegistry();
  registry.register(meta);
  const orm = new ORM(db, registry, options);

  return {
    orm,
    statements,
    client,
  };
}

class FailingBeforeValidateDocument extends Document {
  async beforeValidate(): Promise<void> {
    throw new Error("validation hook failed");
  }
}

class FailingAfterSaveDocument extends Document {
  async afterSave(): Promise<void> {
    throw new Error("after-save hook failed");
  }
}

describe("ORM transaction nesting", () => {
  it("joins nested transactions and commits only once", async () => {
    const { orm, statements, client } = createOrm();
    let outer: ORM | undefined;
    let nested: ORM | undefined;

    await orm.transaction(async (tx) => {
      outer = tx;
      await tx.transaction(async (nestedTx) => {
        nested = nestedTx;
      });
    });

    expect(nested).toBe(outer);
    expect(statements).toEqual(["BEGIN", "COMMIT"]);
    expect(client.release).toHaveBeenCalledOnce();
  });

  it("rolls back the outer transaction when a nested failure is caught", async () => {
    const { orm, statements, client } = createOrm();

    await expect(
      orm.transaction(async (tx) => {
        try {
          await tx.transaction(async () => {
            throw new Error("nested transaction failed");
          });
        } catch {
          // Application code may catch the nested error, but the shared
          // transaction must remain rollback-only.
        }
      }),
    ).rejects.toThrow("nested transaction failed");

    expect(statements).toEqual(["BEGIN", "ROLLBACK"]);
    expect(client.release).toHaveBeenCalledOnce();
  });
});

describe("ORM document lifecycle transactions", () => {
  it("rolls back insert when a pre-validation hook fails", async () => {
    const { orm, statements, client } = createOrm();
    const doc = new FailingBeforeValidateDocument(createMeta(), {
      name: "AUD-001",
    });

    await expect(orm.insert(doc)).rejects.toThrow("validation hook failed");

    expect(statements).toEqual(["BEGIN", "ROLLBACK"]);
    expect(client.release).toHaveBeenCalledOnce();
  });

  it("runs application document hooks in lifecycle order and applies mutations", async () => {
    const events: string[] = [];
    const meta = createMeta();
    const { orm, client } = createOrm(meta, {
      documentEventHooks: async (_doctype, event, data) => {
        events.push(event);
        if (event === "before_save") {
          data.action = "updated by app hook";
        }
      },
    });
    const doc = new Document(meta, { name: "AUD-003", action: "original" });

    await orm.insert(doc);

    expect(events).toEqual([
      "before_validate",
      "validate",
      "before_insert",
      "before_save",
      "after_save",
      "after_insert",
      "on_update",
    ]);
    const insertCall = client.query.mock.calls.find(([sql]) =>
      sql.includes("INSERT INTO tab_audit_log"),
    );
    expect(insertCall?.[1]).toContain("updated by app hook");
  });

  it("rolls back insert when an application document hook fails", async () => {
    const { orm, statements } = createOrm(createMeta(), {
      documentEventHooks: async (_doctype, event) => {
        if (event === "before_save") throw new Error("application hook failed");
      },
    });
    const doc = new Document(createMeta(), { name: "AUD-004" });

    await expect(orm.insert(doc)).rejects.toThrow("application hook failed");
    expect(statements).toEqual(["BEGIN", "ROLLBACK"]);
  });

  it("initializes naming series on the active transaction connection", async () => {
    const meta = {
      ...createMeta(),
      naming_rule: "autoincrement" as const,
    };
    const { orm, statements } = createOrm(meta);
    const doc = new FailingBeforeValidateDocument(meta);

    await expect(orm.insert(doc)).rejects.toThrow("validation hook failed");

    expect(statements[0]).toBe("BEGIN");
    expect(
      statements.some((sql) =>
        sql.includes("CREATE TABLE IF NOT EXISTS nodra_series"),
      ),
    ).toBe(true);
    expect(
      statements.some((sql) => sql.includes("INSERT INTO nodra_series")),
    ).toBe(true);
    expect(statements.at(-1)).toBe("ROLLBACK");
  });

  it("rolls back insert when a post-save hook fails", async () => {
    const { orm, statements, client } = createOrm();
    const doc = new FailingAfterSaveDocument(createMeta(), {
      name: "AUD-002",
    });

    await expect(orm.insert(doc)).rejects.toThrow("after-save hook failed");

    expect(statements[0]).toBe("BEGIN");
    expect(statements.some((sql) => sql.startsWith("INSERT INTO"))).toBe(true);
    expect(statements.at(-1)).toBe("ROLLBACK");
    expect(client.release).toHaveBeenCalledOnce();
  });

  it("rolls back update when a pre-validation hook fails", async () => {
    const { orm, statements, client } = createOrm();
    const doc = new FailingBeforeValidateDocument(createMeta(), {
      name: "AUD-001",
      _isNew: false,
    });

    await expect(orm.update(doc)).rejects.toThrow("validation hook failed");

    expect(statements).toEqual(["BEGIN", "ROLLBACK"]);
    expect(client.release).toHaveBeenCalledOnce();
  });
});


describe("ORM batched Link validation", () => {
  it("checks multiple Link fields to the same DocType with one query", async () => {
    const meta: DocTypeDefinition = {
      ...createMeta(),
      name: "Link Validation Test",
      fields: [
        { fieldname: "customer", fieldtype: "Link", label: "Customer", options: "Party" },
        { fieldname: "supplier", fieldtype: "Link", label: "Supplier", options: "Party" },
        { fieldname: "party_type", fieldtype: "Data", label: "Party Type" },
        { fieldname: "party", fieldtype: "DynamicLink", label: "Party", options: "party_type" },
      ],
    };
    const query = vi.fn(async () => [
      { name: "PTY-001" },
      { name: "PTY-002" },
    ]);
    const db = { query } as unknown as Database;
    const registry = new DocTypeRegistry();
    registry.register(meta);
    const orm = new ORM(db, registry);
    const doc = new Document(meta, {
      customer: "PTY-001",
      supplier: "PTY-002",
      party_type: "Party",
      party: "PTY-001",
    });
    const validator = new LinkValidator();

    await expect(validator.validate(db, doc, meta)).resolves.toBeUndefined();

    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith(
      "SELECT name FROM tab_party WHERE name = ANY($1)",
      [["PTY-001", "PTY-002"]],
    );
  });

  it("reports the field whose linked document does not exist", async () => {
    const meta: DocTypeDefinition = {
      ...createMeta(),
      name: "Missing Link Test",
      fields: [
        { fieldname: "customer", fieldtype: "Link", label: "Customer", options: "Party" },
      ],
    };
    const query = vi.fn(async () => [{ name: "PTY-001" }]);
    const db = { query } as unknown as Database;
    const registry = new DocTypeRegistry();
    registry.register(meta);
    const orm = new ORM(db, registry);
    const doc = new Document(meta, { customer: "PTY-MISSING" });
    const validator = new LinkValidator();

    await expect(validator.validate(db, doc, meta)).rejects.toThrow(
      "Could not find customer: Party PTY-MISSING",
    );
  });
});


describe("ORM batched child inserts", () => {
  it("inserts child rows in one statement and preserves omitted-field defaults", async () => {
    const childMeta: DocTypeDefinition = {
      ...createMeta(),
      name: "Invoice Item",
      is_child: true,
      fields: [
        { fieldname: "item_code", fieldtype: "Data", label: "Item Code" },
        { fieldname: "description", fieldtype: "Data", label: "Description" },
      ],
    };
    const parentMeta: DocTypeDefinition = {
      ...createMeta(),
      name: "Sales Invoice",
      fields: [
        { fieldname: "items", fieldtype: "Table", label: "Items", options: "Invoice Item" },
      ],
    };
    const registry = new DocTypeRegistry();
    registry.register(parentMeta);
    registry.register(childMeta);

    const execute = vi.fn(async () => 2);
    const query = vi.fn(async (_sql: string, _params?: unknown[]) => []);
    const db = { execute, query } as unknown as Database;
    const doc = new Document(parentMeta, {
      name: "INV-001",
      owner: "Administrator",
      modified_by: "Administrator",
      items: [
        { name: "ITEM-001", item_code: "TEA-001" },
        { name: "ITEM-002", item_code: "TEA-002", description: "Black tea" },
      ],
    });
    const childTables = new ChildTableRepository(registry, true);

    await childTables.saveChildren(
      db,
      doc,
      parentMeta,
      new Date("2026-12-15T00:00:00.000Z"),
    );

    expect(execute).toHaveBeenCalledOnce();
    expect(query).toHaveBeenCalledOnce();
    const [sql, params] = query.mock.calls[0]!;
    expect(sql).toContain("INSERT INTO tab_invoice_item");
    expect(sql).toContain("VALUES");
    expect(sql).toContain("DEFAULT");
    expect(sql.match(/\), \(/g)).toHaveLength(1);
    expect(params).toContain("ITEM-001");
    expect(params).toContain("ITEM-002");
    expect(params).toContain("TEA-001");
    expect(params).toContain("TEA-002");
    expect(params).toContain("Black tea");
  });
});


describe("ORM list result counts", () => {
  it("counts grouped rows in the database without applying pagination", async () => {
    const meta: DocTypeDefinition = {
      ...createMeta(),
      name: "List Count Test",
      fields: [
        { fieldname: "status", fieldtype: "Data", label: "Status" },
        { fieldname: "factory", fieldtype: "Data", label: "Factory" },
      ],
    };
    const queryOne = vi.fn(async (_sql: string, _params?: unknown[]) => ({ count: "3" }));
    const db = { queryOne } as unknown as Database;
    const registry = new DocTypeRegistry();
    registry.register(meta);
    const orm = new ORM(db, registry);

    const count = await orm.getListCount(meta.name, {
      fields: ["status"],
      filters: { factory: "F-001" },
      groupBy: "status",
      orderBy: "status desc",
      limit: 10,
      offset: 20,
    });

    expect(count).toBe(3);
    expect(queryOne).toHaveBeenCalledOnce();
    const [sql, params] = queryOne.mock.calls[0]!;
    expect(sql).toContain("SELECT COUNT(*) AS count FROM (SELECT");
    expect(sql).toContain('GROUP BY t."status"');
    expect(sql).toContain('t."factory" = $1');
    expect(sql).not.toContain("LIMIT");
    expect(sql).not.toContain("OFFSET");
    expect(params).toEqual(["F-001"]);
  });

  it("counts distinct selected values rather than source documents", async () => {
    const meta: DocTypeDefinition = {
      ...createMeta(),
      name: "Distinct List Count Test",
      fields: [
        { fieldname: "status", fieldtype: "Data", label: "Status" },
      ],
    };
    const queryOne = vi.fn(async (_sql: string, _params?: unknown[]) => ({ count: "2" }));
    const db = { queryOne } as unknown as Database;
    const registry = new DocTypeRegistry();
    registry.register(meta);
    const orm = new ORM(db, registry);

    const count = await orm.getListCount(meta.name, {
      fields: ["status"],
      distinct: true,
    });

    expect(count).toBe(2);
    expect(queryOne).toHaveBeenCalledOnce();
    expect(queryOne.mock.calls[0]![0]).toContain("SELECT DISTINCT");
  });
});


describe("ORM query field permissions", () => {
  function createFieldPermissionOrm() {
    const meta: DocTypeDefinition = {
      ...createMeta(),
      name: "Employee",
      fields: [
        { fieldname: "status", fieldtype: "Data", label: "Status" },
        { fieldname: "salary", fieldtype: "Currency", label: "Salary" },
      ],
      field_permissions: [
        { role: "Clerk", read: ["status"], write: ["status"] },
      ],
    };
    const query = vi.fn(async (_sql: string, _params?: unknown[]) => []);
    const db = { query } as unknown as Database;
    const registry = new DocTypeRegistry();
    registry.register(meta);
    const orm = new ORM(db, registry, {
      enforceFieldPermissions: true,
      getSession: () => ({ user: "clerk@example.com", roles: ["Clerk"] }),
    });
    return { orm, query, meta, registry, db };
  }

  it("rejects selecting a restricted field before executing SQL", async () => {
    const { orm, query } = createFieldPermissionOrm();

    await expect(
      orm.getAll("Employee", { fields: ["salary"] }),
    ).rejects.toThrow("not permitted to read Employee.salary");

    expect(query).not.toHaveBeenCalled();
  });

  it("rejects aggregate aliases over restricted fields", async () => {
    const { orm, query } = createFieldPermissionOrm();

    await expect(
      orm.getAll("Employee", { fields: ["sum(salary) as total_salary"] }),
    ).rejects.toThrow("not permitted to read Employee.salary");

    expect(query).not.toHaveBeenCalled();
  });

  it("rejects filtering and sorting by restricted fields", async () => {
    const { orm, query } = createFieldPermissionOrm();

    await expect(
      orm.getAll("Employee", {
        filters: { salary: [">", 1000] },
        orderBy: "salary desc",
      }),
    ).rejects.toThrow("not permitted to read Employee.salary");

    expect(query).not.toHaveBeenCalled();
  });

  it("checks field permissions on joined Link targets", async () => {
    const parentMeta: DocTypeDefinition = {
      ...createMeta(),
      name: "Employee",
      fields: [
        { fieldname: "status", fieldtype: "Data", label: "Status" },
        { fieldname: "customer", fieldtype: "Link", label: "Customer", options: "Customer" },
      ],
      field_permissions: [
        { role: "Clerk", read: ["status", "customer"], write: ["status"] },
      ],
    };
    const customerMeta: DocTypeDefinition = {
      ...createMeta(),
      name: "Customer",
      fields: [
        { fieldname: "email", fieldtype: "Data", label: "Email" },
        { fieldname: "tax_id", fieldtype: "Data", label: "Tax ID" },
      ],
      field_permissions: [
        { role: "Clerk", read: ["email"], write: [] },
      ],
    };
    const query = vi.fn(async (_sql: string, _params?: unknown[]) => []);
    const db = { query } as unknown as Database;
    const registry = new DocTypeRegistry();
    registry.register(parentMeta);
    registry.register(customerMeta);
    const orm = new ORM(db, registry, {
      enforceFieldPermissions: true,
      getSession: () => ({ user: "clerk@example.com", roles: ["Clerk"] }),
    });

    await expect(
      orm.getAll("Employee", { fields: ["customer.tax_id"] }),
    ).rejects.toThrow("not permitted to read Customer.tax_id");
    expect(query).not.toHaveBeenCalled();
  });

  it("checks both parent Table and child fields in child-table filters", async () => {
    const childMeta: DocTypeDefinition = {
      ...createMeta(),
      name: "Employee Detail",
      is_child: true,
      fields: [
        { fieldname: "description", fieldtype: "Data", label: "Description" },
        { fieldname: "secret", fieldtype: "Data", label: "Secret" },
      ],
      field_permissions: [
        { role: "Clerk", read: ["description"], write: [] },
      ],
    };
    const parentMeta: DocTypeDefinition = {
      ...createMeta(),
      name: "Employee",
      fields: [
        { fieldname: "status", fieldtype: "Data", label: "Status" },
        { fieldname: "details", fieldtype: "Table", label: "Details", options: "Employee Detail" },
      ],
      field_permissions: [
        { role: "Clerk", read: ["status", "details"], write: ["status"] },
      ],
    };
    const query = vi.fn(async (_sql: string, _params?: unknown[]) => []);
    const db = { query } as unknown as Database;
    const registry = new DocTypeRegistry();
    registry.register(parentMeta);
    registry.register(childMeta);
    const orm = new ORM(db, registry, {
      enforceFieldPermissions: true,
      getSession: () => ({ user: "clerk@example.com", roles: ["Clerk"] }),
    });

    await expect(
      orm.getAll("Employee", { filters: { "details.secret": ["=", "hidden"] } }),
    ).rejects.toThrow("not permitted to read Employee Detail.secret");
    expect(query).not.toHaveBeenCalled();
  });

  it("rejects restricted fields used only for grouping or counting", async () => {
    const { orm, query } = createFieldPermissionOrm();

    await expect(
      orm.getListCount("Employee", { fields: ["salary"], groupBy: "salary" }),
    ).rejects.toThrow("not permitted to read Employee.salary");
    await expect(
      orm.getCount("Employee", { salary: [">", 1000] }),
    ).rejects.toThrow("not permitted to read Employee.salary");

    expect(query).not.toHaveBeenCalled();
  });

  it("rejects DISTINCT over all columns when a hidden field affects row uniqueness", async () => {
    const { orm, query } = createFieldPermissionOrm();

    await expect(
      orm.getAll("Employee", { distinct: true }),
    ).rejects.toThrow("not permitted to read Employee.salary");

    expect(query).not.toHaveBeenCalled();
  });

  it("allows selecting and aggregating fields granted to the role", async () => {
    const { orm, query } = createFieldPermissionOrm();

    await expect(
      orm.getAll("Employee", {
        fields: ["status", "count(*) as total"],
        orderBy: "status desc",
      }),
    ).resolves.toEqual([]);

    expect(query).toHaveBeenCalledOnce();
  });

  it("does not let wildcard field rules bypass their row condition", async () => {
    const { query, meta, db } = createFieldPermissionOrm();
    const conditionalMeta = {
      ...meta,
      field_permissions: [
        {
          role: "Clerk",
          read: ["*"],
          write: ["status"],
          condition: "doc.owner === user.email",
        },
      ],
    };
    const registry = new DocTypeRegistry();
    registry.register(conditionalMeta);
    const orm = new ORM(db, registry, {
      enforceFieldPermissions: true,
      getSession: () => ({ user: "clerk@example.com", roles: ["Clerk"] }),
    });

    await expect(
      orm.getAll("Employee", { fields: ["salary"] }),
    ).rejects.toThrow("not permitted to read Employee.salary");
    expect(query).not.toHaveBeenCalled();
  });

  it("fails closed for conditional field permissions in query expressions", async () => {
    const { query, meta, registry, db } = createFieldPermissionOrm();
    const conditionalMeta = {
      ...meta,
      field_permissions: [
        {
          role: "Clerk",
          read: ["salary", "status"],
          write: ["status"],
          condition: "doc.owner === user.email",
        },
      ],
    };
    const conditionalRegistry = new DocTypeRegistry();
    conditionalRegistry.register(conditionalMeta);
    const orm = new ORM(db, conditionalRegistry, {
      enforceFieldPermissions: true,
      getSession: () => ({ user: "clerk@example.com", roles: ["Clerk"] }),
    });

    await expect(
      orm.getAll("Employee", { fields: ["sum(salary) as total_salary"] }),
    ).rejects.toThrow("not permitted to read Employee.salary");
    expect(query).not.toHaveBeenCalled();
  });
});

describe("ORM stable pagination and sort validation", () => {
  function makeQueryRows() {
    const meta: DocTypeDefinition = {
      ...createMeta(),
      name: "Pagination Test",
      fields: [
        { fieldname: "status", fieldtype: "Data", label: "Status" },
      ],
    };
    const query = vi.fn(async (_sql: string, _params?: unknown[]) => []);
    const db = { query } as unknown as Database;
    const registry = new DocTypeRegistry();
    registry.register(meta);
    const orm = new ORM(db, registry);
    const queryRows = (options: Parameters<ORM["getList"]>[1]) =>
      (orm as unknown as {
        queryRows: (doctype: string, options: NonNullable<Parameters<ORM["getList"]>[1]>) => Promise<unknown[]>;
      }).queryRows(meta.name, options ?? {});
    return { query, queryRows };
  }

  it("routes ordinary paginated getList calls through deterministic ordering", async () => {
    const meta: DocTypeDefinition = {
      ...createMeta(),
      name: "Ordinary Pagination Test",
      fields: [
        { fieldname: "status", fieldtype: "Data", label: "Status" },
      ],
    };
    const query = vi.fn(async (_sql: string, _params?: unknown[]) => []);
    const db = { query } as unknown as Database;
    const registry = new DocTypeRegistry();
    registry.register(meta);
    const orm = new ORM(db, registry);

    await orm.getList(meta.name, { limit: 25, offset: 25 });

    expect(query).toHaveBeenCalledOnce();
    expect(query.mock.calls[0]![0]).toContain("ORDER BY t.name ASC");
    expect(query.mock.calls[0]![0]).toContain("LIMIT 25 OFFSET 25");
  });

  it("adds document name as a deterministic tie-breaker for paginated lists", async () => {
    const { query, queryRows } = makeQueryRows();

    await queryRows({ fields: ["status"], orderBy: "status desc", limit: 20, offset: 40 });

    expect(query).toHaveBeenCalledOnce();
    expect(query.mock.calls[0]![0]).toContain('ORDER BY t."status" DESC, t.name ASC');
  });

  it("does not add a document tie-breaker to distinct or grouped result sets", async () => {
    const { query, queryRows } = makeQueryRows();

    await queryRows({ fields: ["status"], distinct: true, orderBy: "status", limit: 20 });

    expect(query.mock.calls[0]![0]).toContain('ORDER BY t."status" ASC');
    expect(query.mock.calls[0]![0]).not.toContain("t.name ASC");
  });

  it.each(["status sideways", "status asc extra", "status,,name", ",status", "status,"])(
    "rejects malformed sort expressions before querying: %s",
    async (orderBy) => {
      const { query, queryRows } = makeQueryRows();
      await expect(queryRows({ orderBy })).rejects.toThrow(/Invalid orderBy/);
      expect(query).not.toHaveBeenCalled();
    },
  );

  it("validates sorting on the ordinary getList and getFirst paths", async () => {
    const { orm, client } = createOrm();
    await expect(orm.getList("Audit Log", { orderBy: "action sideways" }))
      .rejects.toThrow("Invalid orderBy direction: sideways");
    await expect(orm.getFirst("Audit Log", { orderBy: "action asc extra" }))
      .rejects.toThrow("Invalid orderBy expression: action asc extra");
    expect(client.query).not.toHaveBeenCalled();
  });

  it("rejects unsupported sort directions instead of silently treating them as ascending", async () => {
    const { query, queryRows } = makeQueryRows();

    await expect(queryRows({ orderBy: "status sideways" })).rejects.toThrow(
      "Invalid orderBy direction: sideways",
    );
    expect(query).not.toHaveBeenCalled();
  });
});

describe("ORM metadata-backed SQL identifiers", () => {
  it("rejects unknown fields and filters on the simple getList path", async () => {
    const { orm, client } = createOrm();
    await expect(orm.getList("Audit Log", { fields: ["missing_column"] }))
      .rejects.toThrow('Unknown or non-column field "Audit Log.missing_column"');
    await expect(orm.getList("Audit Log", { filters: { missing_column: "x" } }))
      .rejects.toThrow('Unknown or non-column field "Audit Log.missing_column"');
    expect(client.query).not.toHaveBeenCalled();
  });

  it("rejects unknown fields and filters on the simple getFirst path", async () => {
    const { orm, client } = createOrm();
    await expect(orm.getFirst("Audit Log", { fields: ["missing_column"] }))
      .rejects.toThrow('Unknown or non-column field "Audit Log.missing_column"');
    await expect(orm.getFirst("Audit Log", { filters: { missing_column: "x" } }))
      .rejects.toThrow('Unknown or non-column field "Audit Log.missing_column"');
    expect(client.query).not.toHaveBeenCalled();
  });


  it("rejects SQL fragments in selected field paths before querying", async () => {
    const { orm, client } = createOrm();
    await expect(
      orm.getAll("Audit Log", { fields: ["action; DROP TABLE users"] }),
    ).rejects.toThrow("Invalid field path");
    expect(client.query).not.toHaveBeenCalled();
  });

  it("rejects unknown columns before querying", async () => {
    const { orm, client } = createOrm();
    await expect(
      orm.getAll("Audit Log", { fields: ["not_a_real_field"] }),
    ).rejects.toThrow('Unknown or non-column field "Audit Log.not_a_real_field"');
    expect(client.query).not.toHaveBeenCalled();
  });

  it("validates fields used in ORDER BY and GROUP BY against metadata", async () => {
    const { orm, client } = createOrm();
    await expect(
      orm.getAll("Audit Log", { orderBy: "missing_column desc" }),
    ).rejects.toThrow('Unknown or non-column field "Audit Log.missing_column"');
    await expect(
      orm.getAll("Audit Log", { groupBy: "missing_column" }),
    ).rejects.toThrow('Unknown or non-column field "Audit Log.missing_column"');
    expect(client.query).not.toHaveBeenCalled();
  });
});


describe("ORM setValue atomicity", () => {
  it("locks and authorizes the persisted row before updating it in one transaction", async () => {
    const { orm, client, statements } = createOrm();
    const stored = { name: "AUD-1", action: "before" };
    const updated = { name: "AUD-1", action: "after" };

    client.query.mockImplementation(async (sql: string) => {
      statements.push(sql);
      if (sql.startsWith("SELECT *")) {
        return { rows: [stored] as never[], rowCount: 1 };
      }
      if (sql.startsWith("UPDATE")) {
        return { rows: [updated] as never[], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    await orm.setValue("Audit Log", "AUD-1", "action", "after");

    const lockIndex = statements.findIndex((sql) => sql.includes("FOR UPDATE"));
    const updateIndex = statements.findIndex((sql) => sql.startsWith("UPDATE"));

    expect(statements[0]).toBe("BEGIN");
    expect(lockIndex).toBeGreaterThan(0);
    expect(updateIndex).toBeGreaterThan(lockIndex);
    expect(statements.at(-1)).toBe("COMMIT");
  });

  it("rejects unknown fields without selecting or updating a document", async () => {
    const { orm, client, statements } = createOrm();

    await expect(
      orm.setValue("Audit Log", "AUD-1", "unknown_field", "value"),
    ).rejects.toThrow('Cannot set unknown or non-column field "Audit Log.unknown_field"');

    expect(statements.some((sql) => sql.includes("FOR UPDATE"))).toBe(false);
    expect(statements.some((sql) => sql.startsWith("UPDATE"))).toBe(false);
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
  });
});

describe("ORM child field write permissions", () => {
  it("rejects changes to restricted child fields using the persisted child snapshot", async () => {
    const childMeta: DocTypeDefinition = {
      ...createMeta(),
      name: "Employee Detail",
      is_child: true,
      fields: [
        { fieldname: "description", fieldtype: "Data", label: "Description" },
        { fieldname: "secret", fieldtype: "Data", label: "Secret" },
      ],
      field_permissions: [
        { role: "Clerk", read: ["description"], write: ["description"] },
      ],
    };
    const parentMeta: DocTypeDefinition = {
      ...createMeta(),
      name: "Employee",
      fields: [
        { fieldname: "status", fieldtype: "Data", label: "Status" },
        { fieldname: "details", fieldtype: "Table", label: "Details", options: childMeta.name },
      ],
    };
    const statements: string[] = [];
    const client = {
      query: vi.fn(async (sql: string) => {
        statements.push(sql);
        const normalizedSql = sql.replace(/["\s]+/g, " ").trim().toLowerCase();

        if (
          normalizedSql.startsWith("select * from tab_employee ") &&
          normalizedSql.includes("for update")
        ) {
          return {
            rows: [{ name: "EMP-1", status: "Active", docstatus: 0 }] as never[],
            rowCount: 1,
          };
        }

        if (normalizedSql.startsWith("select * from tab_employee_detail ")) {
          return {
            rows: [{
              name: "DET-1",
              parent: "EMP-1",
              parenttype: "Employee",
              parentfield: "details",
              description: "Before",
              secret: "Existing secret",
            }] as never[],
            rowCount: 1,
          };
        }

        return { rows: [], rowCount: 0 };
      }),
      release: vi.fn(),
    };
    const pool = { connect: vi.fn().mockResolvedValue(client) };
    const db = { getPool: () => pool } as unknown as Database;
    const registry = new DocTypeRegistry();
    registry.register(parentMeta);
    registry.register(childMeta);
    const orm = new ORM(db, registry, {
      childTables: true,
      enforceFieldPermissions: true,
      getSession: () => ({ user: "clerk@example.com", roles: ["Clerk"] }),
    });
    const doc = new Document(parentMeta, {
      name: "EMP-1",
      _isNew: false,
      status: "Active",
      details: [{
        name: "DET-1",
        description: "Updated description",
        secret: "Attempted secret change",
      }],
    });

    await expect(orm.update(doc)).rejects.toThrow(
      "not permitted to write Employee Detail.secret",
    );
    expect(
      statements.some((sql) =>
        sql.replace(/["\s]+/g, " ").trim().toLowerCase()
          .startsWith("select * from tab_employee "),
      ),
    ).toBe(true);
    expect(
      statements.some((sql) =>
        sql.replace(/["\s]+/g, " ").trim().toLowerCase()
          .startsWith("select * from tab_employee_detail "),
      ),
    ).toBe(true);
    expect(statements.some((sql) => sql.startsWith("UPDATE tab_employee"))).toBe(false);
    expect(statements.at(-1)).toBe("ROLLBACK");
    expect(client.release).toHaveBeenCalledOnce();
  });
});

describe("ORM delete atomicity and permissions", () => {
  it("locks and authorizes the persisted row before deleting it", async () => {
    const { orm, client, statements } = createOrm();
    client.query.mockImplementation(async (sql: string) => {
      statements.push(sql);
      if (sql.startsWith("SELECT *")) {
        return { rows: [{ name: "AUD-DEL-1", action: "remove", docstatus: 0 }] as never[], rowCount: 1 };
      }
      if (sql.startsWith("DELETE FROM tab_audit_log")) {
        return { rows: [{ name: "AUD-DEL-1" }] as never[], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    await orm.deleteDoc("Audit Log", "AUD-DEL-1");

    const lockIndex = statements.findIndex((sql) => sql.includes("FOR UPDATE"));
    const deleteIndex = statements.findIndex((sql) => sql.startsWith("DELETE FROM tab_audit_log"));
    expect(statements[0]).toBe("BEGIN");
    expect(lockIndex).toBeGreaterThan(0);
    expect(deleteIndex).toBeGreaterThan(lockIndex);
    expect(statements.at(-1)).toBe("COMMIT");
  });

  it("rejects deletion of submitted documents before deleting parent or child rows", async () => {
    const meta = { ...createMeta(), is_submittable: true };
    const { orm, client, statements } = createOrm(meta);
    client.query.mockImplementation(async (sql: string) => {
      statements.push(sql);
      if (sql.startsWith("SELECT *")) {
        return { rows: [{ name: "AUD-DEL-2", action: "submitted", docstatus: 1 }] as never[], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    await expect(orm.deleteDoc(meta.name, "AUD-DEL-2")).rejects.toThrow(
      "is submitted. Cancel it before deleting",
    );
    expect(statements.some((sql) => sql.startsWith("DELETE FROM"))).toBe(false);
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
  });

  it("checks delete permission against the locked persisted document", async () => {
    const meta = {
      ...createMeta(),
      permissions: [{
        role: "Reader",
        read: true,
        write: false,
        create: false,
        delete: false,
        submit: false,
        cancel: false,
        amend: false,
        if_owner: false,
      }],
    };
    const { orm, client, statements } = createOrm(meta, {
      enforcePermissions: true,
      getSession: () => ({ user: "reader@example.com", roles: ["Reader"] }),
    });
    client.query.mockImplementation(async (sql: string) => {
      statements.push(sql);
      if (sql.startsWith("SELECT *")) {
        return { rows: [{ name: "AUD-DEL-3", owner: "reader@example.com", action: "readable" }] as never[], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    await expect(orm.deleteDoc(meta.name, "AUD-DEL-3")).rejects.toThrow(
      "has no delete permission",
    );
    expect(statements.some((sql) => sql.startsWith("DELETE FROM"))).toBe(false);
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
  });

  it("rolls back deletion when an after-delete application hook fails", async () => {
    const { orm, client, statements } = createOrm(createMeta(), {
      documentEventHooks: async (_doctype, event) => {
        if (event === "after_delete") throw new Error("after-delete hook failed");
      },
    });
    client.query.mockImplementation(async (sql: string) => {
      statements.push(sql);
      if (sql.startsWith("SELECT *")) {
        return { rows: [{ name: "AUD-DEL-4", action: "remove", docstatus: 0 }] as never[], rowCount: 1 };
      }
      if (sql.startsWith("DELETE FROM tab_audit_log")) {
        return { rows: [{ name: "AUD-DEL-4" }] as never[], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    await expect(orm.deleteDoc("Audit Log", "AUD-DEL-4")).rejects.toThrow(
      "after-delete hook failed",
    );
    expect(statements.some((sql) => sql.startsWith("DELETE FROM tab_audit_log"))).toBe(true);
    expect(statements.at(-1)).toBe("ROLLBACK");
    expect(client.release).toHaveBeenCalledOnce();
  });
});


describe("ORM pagination input validation", () => {
  it.each([
    ["limit", -1],
    ["limit", 1.5],
    ["limit", Number.NaN],
    ["limit", Number.POSITIVE_INFINITY],
    ["limit", Number.MAX_SAFE_INTEGER + 1],
    ["offset", -1],
    ["offset", 2.5],
    ["offset", Number.NaN],
  ] as const)("rejects invalid %s values before querying", async (field, value) => {
    const { orm, client } = createOrm();

    await expect(
      orm.getList("Audit Log", { [field]: value }),
    ).rejects.toThrow(`Invalid pagination: "${field}" must be a non-negative safe integer`);

    expect(client.query).not.toHaveBeenCalled();
  });

  it("accepts zero limit and offset", async () => {
    const query = vi.fn(async (_sql: string, _params?: unknown[]): Promise<unknown[]> => []);
    const db = { query } as unknown as Database;
    const registry = new DocTypeRegistry();
    registry.register(createMeta());
    const orm = new ORM(db, registry);

    await expect(
      orm.getList("Audit Log", { limit: 0, offset: 0 }),
    ).resolves.toEqual([]);

    expect(query).toHaveBeenCalledOnce();
    expect(query.mock.calls[0]![0]).toContain("LIMIT 0 OFFSET 0");
  });

  it("validates pagination on the advanced query path", async () => {
    const { orm, client } = createOrm();

    await expect(
      orm.getAll("Audit Log", { limit: Number.NaN }),
    ).rejects.toThrow('Invalid pagination: "limit" must be a non-negative safe integer');

    expect(client.query).not.toHaveBeenCalled();
  });
});
