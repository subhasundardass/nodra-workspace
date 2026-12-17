import { describe, expect, it } from "vitest";
import { AppError, AuthenticationError, DatabaseError, DuplicateError, MandatoryError, NodraError, NotFoundError, PermissionError, ValidationError, serializeError } from "./errors";

describe("Nodra error hierarchy", () => {
  it("provides stable codes and HTTP statuses", () => {
    expect(new ValidationError("Invalid input")).toMatchObject({ name: "ValidationError", code: "VALIDATION_ERROR", httpStatus: 400 });
    expect(new MandatoryError("customer", "Invoice").code).toBe("MANDATORY_FIELD_MISSING");
    expect(new AuthenticationError().httpStatus).toBe(401);
    expect(new PermissionError("Not allowed").code).toBe("PERMISSION_DENIED");
    expect(new NotFoundError("Invoice", "INV-1").httpStatus).toBe(404);
    expect(new DuplicateError("Invoice", "INV-1").httpStatus).toBe(409);
  });
  it("keeps validation details in serialized responses", () => {
    expect(serializeError(new MandatoryError("customer", "Invoice"))).toMatchObject({
      type: "MandatoryError", code: "MANDATORY_FIELD_MISSING", httpStatus: 400,
      details: [{ field: "customer", message: "This field is required" }],
    });
  });
  it("preserves database causes without serializing driver details", () => {
    const cause = new Error("password=secret; relation tbl_private does not exist");
    const error = new DatabaseError("Database query failed", { cause });
    expect(error.cause).toBe(cause);
    expect(serializeError(error)).toEqual({ type: "DatabaseError", code: "DATABASE_ERROR", message: "Database query failed", httpStatus: 500 });
    expect(JSON.stringify(error)).not.toContain("secret");
  });
  it("does not expose unknown internal messages", () => {
    expect(serializeError(new Error("SQL failed: sensitive details"))).toEqual({
      type: "InternalServerError", code: "INTERNAL_ERROR", message: "An unexpected error occurred", httpStatus: 500,
    });
    expect(serializeError("unexpected")).toMatchObject({ code: "INTERNAL_ERROR", httpStatus: 500 });
  });
  it("supports application-defined codes", () => {
    expect(serializeError(new AppError("Order limit exceeded", 422, "ORDER_LIMIT_EXCEEDED"))).toMatchObject({
      type: "AppError", code: "ORDER_LIMIT_EXCEEDED", httpStatus: 422,
    });
  });
  it("retains instanceof behavior", () => { expect(new NotFoundError("Invoice", "INV-1")).toBeInstanceOf(NodraError); });
});
