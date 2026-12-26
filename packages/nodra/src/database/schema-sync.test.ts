import { describe, expect, it } from "vitest";
import type { DocTypeDefinition } from "../core/doctype/schema";
import { SchemaSync } from "./schema-sync";

function createMeta(): DocTypeDefinition {
  return {
    name: "Naming Test",
    module: "Test",
    naming_rule: "series",
    naming_series: "NT-YY-#####",
    is_submittable: false,
    is_child: false,
    is_single: false,
    is_tree: false,
    is_virtual: false,
    fields: [
      { fieldname: "name", fieldtype: "Data", label: "ID" },
      { fieldname: "title", fieldtype: "Data", label: "Title" },
    ],
    permissions: [],
  };
}

describe("SchemaSync document identity constraints", () => {
  const schema = new SchemaSync();

  it("creates a composite unique index from DocType metadata", () => {
    const doctype = {
      ...createMeta(),
      unique_constraints: [{ fields: ["factory", "lot_no"] }],
      fields: [
        ...createMeta().fields,
        { fieldname: "factory", fieldtype: "Link" as const, label: "Factory", reqd: true },
        { fieldname: "lot_no", fieldtype: "Data" as const, label: "Lot No", reqd: true },
      ],
    };

    expect(schema.generateIndexes(doctype)).toContain(
      "CREATE UNIQUE INDEX IF NOT EXISTS uq_tab_naming_test_factory_lot_no ON tab_naming_test (factory, lot_no)",
    );
  });

  it("creates every DocType name column as the primary key", () => {
    const sql = schema.generateCreateTable(createMeta());

    expect(sql).toContain("name VARCHAR(255) PRIMARY KEY");
  });

  it("adds a primary key to legacy DocType tables whose name column is not constrained", () => {
    const statements = schema.generateAlterTable(createMeta(), [
      {
        column_name: "name",
        data_type: "text",
        is_nullable: "NO",
        column_default: null,
        is_unique: false,
        is_primary_key: false,
      },
      {
        column_name: "title",
        data_type: "text",
        is_nullable: "YES",
        column_default: null,
        is_unique: false,
        is_primary_key: false,
      },
    ]);

    expect(statements).toContain(
      'ALTER TABLE tab_naming_test ADD PRIMARY KEY (name)',
    );
  });

  it("does not add a duplicate primary key when the name column is already constrained", () => {
    const statements = schema.generateAlterTable(createMeta(), [
      {
        column_name: "name",
        data_type: "text",
        is_nullable: "NO",
        column_default: null,
        is_unique: true,
        is_primary_key: true,
      },
      {
        column_name: "title",
        data_type: "text",
        is_nullable: "YES",
        column_default: null,
        is_unique: false,
        is_primary_key: false,
      },
    ]);

    expect(
      statements.some((statement) => statement.includes("PRIMARY KEY")),
    ).toBe(false);
  });
});
