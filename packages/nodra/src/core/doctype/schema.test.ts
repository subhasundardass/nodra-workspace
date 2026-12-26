import { describe, expect, it } from "vitest";
import { parseDocType } from "./schema";

function validDocType(overrides: Record<string, unknown> = {}) {
  return {
    name: "Sales Invoice",
    module: "Accounts",
    fields: [{ fieldname: "customer_name", fieldtype: "Data", label: "Customer Name" }],
    ...overrides,
  };
}

describe("DocType SQL identifier validation", () => {
  it("accepts ordinary human-readable DocType names and field identifiers", () => {
    expect(parseDocType(validDocType()).name).toBe("Sales Invoice");
  });

  it.each(["Sales-Invoice", "Sales.Invoice", "Sales; DROP TABLE users"])(
    "rejects unsafe DocType name %s",
    (name) => {
      expect(() => parseDocType(validDocType({ name }))).toThrow(
        "contains characters that cannot be used in a table name",
      );
    },
  );

  it.each(["customer-name", "customer.name", "customer name", "x; DROP TABLE users"])(
    "rejects unsafe field identifier %s",
    (fieldname) => {
      expect(() =>
        parseDocType(
          validDocType({
            fields: [{ fieldname, fieldtype: "Data", label: "Customer" }],
          }),
        ),
      ).toThrow("fieldname must be a valid SQL column identifier");
    },
  );
});


describe("DocType composite unique constraints", () => {
  it("accepts combinations of required database-backed fields", () => {
    const doctype = parseDocType(
      validDocType({
        fields: [
          { fieldname: "factory", fieldtype: "Link", label: "Factory", reqd: true },
          { fieldname: "lot_no", fieldtype: "Data", label: "Lot No", reqd: true },
        ],
        unique_constraints: [{ fields: ["factory", "lot_no"] }],
      }),
    );

    expect(doctype.unique_constraints).toEqual([
      { fields: ["factory", "lot_no"] },
    ]);
  });

  it("rejects unknown or optional fields", () => {
    expect(() =>
      parseDocType(
        validDocType({
          fields: [{ fieldname: "factory", fieldtype: "Data", label: "Factory", reqd: true }],
          unique_constraints: [{ fields: ["factory", "lot_no"] }],
        }),
      ),
    ).toThrow('references unknown field "lot_no"');

    expect(() =>
      parseDocType(
        validDocType({
          fields: [
            { fieldname: "factory", fieldtype: "Data", label: "Factory", reqd: true },
            { fieldname: "lot_no", fieldtype: "Data", label: "Lot No" },
          ],
          unique_constraints: [{ fields: ["factory", "lot_no"] }],
        }),
      ),
    ).toThrow('field "lot_no" must be required');
  });

  it("rejects constraints with fewer than two fields or repeated fields", () => {
    expect(() =>
      parseDocType(validDocType({ unique_constraints: [{ fields: ["customer_name"] }] })),
    ).toThrow("at least two field names");

    expect(() =>
      parseDocType(validDocType({ unique_constraints: [{ fields: ["customer_name", "customer_name"] }] })),
    ).toThrow("must not repeat");
  });
});
