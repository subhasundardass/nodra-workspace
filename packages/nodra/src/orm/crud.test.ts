import { describe, expect, it, vi } from "vitest";
import type { PoolClient } from "pg";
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

function createOrm() {
  const statements: string[] = [];
  const client = {
    query: vi.fn(async (sql: string) => {
      statements.push(sql);
      return { rows: [], rowCount: 0 };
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
  registry.register(createMeta());
  const orm = new ORM(db, registry);

  return {
    orm,
    statements,
    client: client as unknown as PoolClient,
  };
}

class FailingBeforeValidateDocument extends Document {
  async beforeValidate(): Promise<void> {
    throw new Error("validation hook failed");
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
