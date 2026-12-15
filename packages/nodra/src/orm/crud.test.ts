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
