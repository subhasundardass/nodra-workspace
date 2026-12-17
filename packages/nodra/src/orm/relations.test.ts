import { describe, expect, it, vi } from "vitest";
import type { Database } from "../database/connection";
import { DocTypeRegistry } from "../core/doctype/registry";
import type { DocTypeDefinition } from "../core/doctype/schema";
import { ORM } from "./crud";

describe("ORM getAll relations", () => {
  it("loads a forward relation when its Link field is not in the requested parent fields", async () => {
    const customerMeta: DocTypeDefinition = {
      name: "Customer",
      module: "CRM",
      naming_rule: "field",
      naming_field: "name",
      is_submittable: false,
      is_child: false,
      is_single: false,
      is_tree: false,
      is_virtual: false,
      fields: [
        { fieldname: "display_name", fieldtype: "Data", label: "Display Name" },
        { fieldname: "primary_contact", fieldtype: "Link", label: "Primary Contact", options: "Contact" },
      ],
      permissions: [],
    };
    const contactMeta: DocTypeDefinition = {
      name: "Contact",
      module: "CRM",
      naming_rule: "field",
      naming_field: "name",
      is_submittable: false,
      is_child: false,
      is_single: false,
      is_tree: false,
      is_virtual: false,
      fields: [
        { fieldname: "full_name", fieldtype: "Data", label: "Full Name" },
      ],
      permissions: [],
    };
    const query = vi.fn(async (sql: string) => {
      if (sql.includes("FROM tab_customer")) {
        return [{ name: "CUS-001", display_name: "Acme", primary_contact: "CON-001" }];
      }
      if (sql.includes("FROM tab_contact")) {
        return [{ name: "CON-001", full_name: "Ada Lovelace" }];
      }
      return [];
    });
    const db = { query } as unknown as Database;
    const registry = new DocTypeRegistry();
    registry.register(customerMeta);
    registry.register(contactMeta);
    const orm = new ORM(db, registry);

    const rows = await orm.getAll("Customer", {
      fields: ["display_name"],
      withRelations: {
        contact: {
          doctype: "Contact",
          linkField: "primary_contact",
          type: "one",
          direction: "forward",
          fields: ["full_name"],
        },
      },
    });

    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0]![0]).toContain('t."primary_contact" AS "primary_contact"');
    expect(rows).toEqual([
      {
        display_name: "Acme",
        contact: { full_name: "Ada Lovelace" },
      },
    ]);
  });

  it("does not expose a reverse relation Link field added only for matching", async () => {
    const companyMeta: DocTypeDefinition = {
      name: "Company",
      module: "CRM",
      naming_rule: "field",
      naming_field: "name",
      is_submittable: false,
      is_child: false,
      is_single: false,
      is_tree: false,
      is_virtual: false,
      fields: [
        { fieldname: "company_name", fieldtype: "Data", label: "Company Name" },
      ],
      permissions: [],
    };
    const contactMeta: DocTypeDefinition = {
      name: "Contact",
      module: "CRM",
      naming_rule: "field",
      naming_field: "name",
      is_submittable: false,
      is_child: false,
      is_single: false,
      is_tree: false,
      is_virtual: false,
      fields: [
        { fieldname: "full_name", fieldtype: "Data", label: "Full Name" },
        { fieldname: "company", fieldtype: "Link", label: "Company", options: "Company" },
      ],
      permissions: [],
    };
    const query = vi.fn(async (sql: string) => {
      if (sql.includes("FROM tab_company")) {
        return [{ name: "COM-001", company_name: "Example Ltd" }];
      }
      if (sql.includes("FROM tab_contact")) {
        return [{ name: "CON-001", full_name: "Grace Hopper", company: "COM-001" }];
      }
      return [];
    });
    const db = { query } as unknown as Database;
    const registry = new DocTypeRegistry();
    registry.register(companyMeta);
    registry.register(contactMeta);
    const orm = new ORM(db, registry);

    const rows = await orm.getAll("Company", {
      fields: ["company_name"],
      withRelations: {
        contacts: {
          doctype: "Contact",
          linkField: "company",
          type: "many",
          fields: ["full_name"],
        },
      },
    });

    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[1]![0]).toContain('t."company" AS "company"');
    expect(rows).toEqual([
      {
        company_name: "Example Ltd",
        contacts: [{ name: "CON-001", full_name: "Grace Hopper" }],
      },
    ]);
  });
});
