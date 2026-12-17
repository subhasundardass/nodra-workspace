import { describe, expect, it } from "vitest";
import { AppError, AuthenticationError, DatabaseError, DuplicateError, MandatoryError, NodraError, NotFoundError, PermissionError, ValidationError, serializeError, formatErrorDiagnostic } from "./errors";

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


describe("error source and diagnostics", () => {
  it("captures a useful source frame without exposing it in API responses", () => {
    const error = new ValidationError("Invalid input");
    expect(error.source?.file).toContain("errors.test");
    expect(error.source?.line).toBeGreaterThan(0);
    expect(serializeError(error)).not.toHaveProperty("source");
    expect(serializeError(error)).not.toHaveProperty("stack");
  });
  it("preserves an explicit source through a wrapper error", () => {
    const source = { file: "apps/myshop/sales_invoice.ts", line: 42, column: 9 };
    const original = new NodraError("Original failure", 400, { source });
    const wrapped = new DatabaseError("Operation failed", { cause: original });
    expect(wrapped.source).toEqual(source);
    expect(formatErrorDiagnostic(wrapped, "req_test")).toMatchObject({
      requestId: "req_test", source, cause: { type: "NodraError", source },
    });
  });
  it("adds request IDs to safe responses without exposing diagnostics", () => {
    const response = serializeError(new Error("private details"), "req_123");
    expect(response).toMatchObject({ requestId: "req_123", httpStatus: 500 });
    expect(response).not.toHaveProperty("source");
    expect(response).not.toHaveProperty("stack");
  });
  it("formats unknown errors for trusted diagnostics", () => {
    const error = new Error("driver detail");
    expect(formatErrorDiagnostic(error, "req_diag")).toMatchObject({
      type: "InternalServerError", requestId: "req_diag",
      message: "An unexpected error occurred", stack: expect.stringContaining("driver detail"),
    });
  });
});
