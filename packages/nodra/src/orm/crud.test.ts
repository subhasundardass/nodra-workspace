import { describe, expect, it, vi } from "vitest";
import type { Database } from "../database/connection";
import { Document } from "../core/document/document";
import { DocTypeRegistry } from "../core/doctype/registry";
import type { DocTypeDefinition } from "../core/doctype/schema";
import { ORM } from "./crud";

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

function createOrm(meta: DocTypeDefinition = createMeta()) {
  const statements: string[] = [];
  const client = {
    query: vi.fn(async (sql: string) => {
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
  const orm = new ORM(db, registry);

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
        { fieldname: "party", fieldtype: "Dynamic Link", label: "Party", options: "party_type" },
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
    const validate = (orm as unknown as {
      validateLinks: (document: Document, definition: DocTypeDefinition) => Promise<void>;
    }).validateLinks.bind(orm);

    await expect(validate(doc, meta)).resolves.toBeUndefined();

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
    const validate = (orm as unknown as {
      validateLinks: (document: Document, definition: DocTypeDefinition) => Promise<void>;
    }).validateLinks.bind(orm);

    await expect(validate(doc, meta)).rejects.toThrow(
      "Could not find customer: Party PTY-MISSING",
    );
  });
});
