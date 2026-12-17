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
