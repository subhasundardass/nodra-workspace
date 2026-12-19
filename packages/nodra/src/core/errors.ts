/**
 * Nodra framework errors. Use specific errors for expected failures.
 * Unknown exceptions are sanitized by serializeError() at API boundaries.
 */
export interface ErrorDetail { field: string; message: string }
export interface ErrorSource { file: string; line: number; column?: number }
export interface ErrorDiagnostic extends ErrorJSON { source?: ErrorSource; stack?: string; cause?: { type: string; message: string; source?: ErrorSource; stack?: string } }
export interface ErrorJSON { type: string; code: string; message: string; httpStatus: number; requestId?: string; details?: ErrorDetail[] }
export interface NodraErrorOptions { code?: string; cause?: unknown; source?: ErrorSource }


function sourceFromStack(stack?: string): ErrorSource | undefined {
  if (!stack) return undefined;
  for (const rawFrame of stack.split("\n").slice(1)) {
    const frame = rawFrame.trim().replace(/^at\s+/, "").replace(/^.*\(/, "").replace(/\)$/, "");
    if (frame.includes("node:internal") || frame.includes("/node_modules/") || frame.includes("\\node_modules\\")) continue;
    const match = /(.+):(\d+):(\d+)$/.exec(frame);
    if (!match) continue;
    const filePart = match[1];
    const linePart = match[2];
    const columnPart = match[3];
    if (!filePart || !linePart || !columnPart) continue;
    const file = filePart.replace(/^file:\/\//, "");
    if (/[\\/]core[\\/]errors\.(?:[cm]?js|ts)$/.test(file)) continue;
    const line = Number(linePart);
    const column = Number(columnPart);
    if (file && line > 0 && column > 0) return { file, line, column };
  }
  return undefined;
}
function getErrorSource(error: unknown): ErrorSource | undefined {
  if (!(error instanceof Error)) return undefined;
  if (error instanceof NodraError && error.source) return error.source;
  return sourceFromStack(error.stack);
}

export class NodraError extends Error {
  public readonly httpStatus: number;
  public readonly code: string;
  public readonly source?: ErrorSource;
  constructor(message: string, httpStatus = 500, options: NodraErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "NodraError";
    this.httpStatus = httpStatus;
    this.code = options.code ?? ({
      400: "VALIDATION_ERROR",
      401: "AUTHENTICATION_REQUIRED",
      403: "PERMISSION_DENIED",
      404: "NOT_FOUND",
      409: "INVALID_STATE",
    }[httpStatus] ?? "INTERNAL_ERROR");
    this.source = options.source ?? getErrorSource(options.cause) ?? sourceFromStack(this.stack);
    Object.setPrototypeOf(this, new.target.prototype);
  }
  toJSON(): ErrorJSON {
    return { type: this.name, code: this.code, message: this.message, httpStatus: this.httpStatus };
  }
}

export class ValidationError extends NodraError {
  public readonly details: ErrorDetail[];
  constructor(message: string, options?: { details?: ErrorDetail[] }, code = "VALIDATION_ERROR") {
    super(message, 400, { code });
    this.name = "ValidationError";
    this.details = options?.details ?? [];
  }
  override toJSON(): ErrorJSON { return { ...super.toJSON(), details: this.details }; }
}
export class MandatoryError extends ValidationError {
  public readonly fieldname: string;
  public readonly doctype: string;
  constructor(fieldname: string, doctype: string) {
    super(`${doctype}: "${fieldname}" is a mandatory field`, {
      details: [{ field: fieldname, message: "This field is required" }],
    }, "MANDATORY_FIELD_MISSING");
    this.name = "MandatoryError"; this.fieldname = fieldname; this.doctype = doctype;
  }
}
export class LinkValidationError extends ValidationError {
  public readonly fieldname: string; public readonly doctype: string; public readonly value: string;
  constructor(fieldname: string, doctype: string, value: string) {
    super(`Link validation failed: "${value}" not found in ${doctype}`, {
      details: [{ field: fieldname, message: `"${value}" is not a valid ${doctype}` }],
    }, "LINK_TARGET_NOT_FOUND");
    this.name = "LinkValidationError"; this.fieldname = fieldname; this.doctype = doctype; this.value = value;
  }
}
export class AuthenticationError extends NodraError {
  constructor(message = "Authentication failed") { super(message, 401, { code: "AUTHENTICATION_REQUIRED" }); this.name = "AuthenticationError"; }
}
export class PermissionError extends NodraError {
  public readonly doctype?: string; public readonly action?: string;
  constructor(doctypeOrMessage: string, action?: string, message?: string) {
    if (action === undefined) super(doctypeOrMessage, 403, { code: "PERMISSION_DENIED" });
    else {
      super(message ?? `You do not have permission to ${action} ${doctypeOrMessage}`, 403, { code: "PERMISSION_DENIED" });
      this.doctype = doctypeOrMessage; this.action = action;
    }
    this.name = "PermissionError";
  }
}
export class NotFoundError extends NodraError {
  public readonly doctype: string; public readonly docName: string;
  constructor(doctype: string, docName: string) {
    super(`${doctype} "${docName}" not found`, 404, { code: "NOT_FOUND" });
    this.name = "NotFoundError"; this.doctype = doctype; this.docName = docName;
  }
}
export class DuplicateError extends NodraError {
  public readonly doctype: string; public readonly docName: string;
  constructor(doctype: string, docName: string) {
    super(`${doctype} "${docName}" already exists`, 409, { code: "DUPLICATE_RECORD" });
    this.name = "DuplicateError"; this.doctype = doctype; this.docName = docName;
  }
}
export class InvalidStateError extends NodraError {
  public readonly doctype?: string; public readonly from?: string; public readonly to?: string;
  constructor(message: string, options?: { doctype?: string; from?: string; to?: string }) {
    super(message, 409, { code: "INVALID_STATE" });
    this.name = "InvalidStateError"; this.doctype = options?.doctype; this.from = options?.from; this.to = options?.to;
  }
}
export class DatabaseError extends NodraError {
  constructor(message = "A database operation failed", options?: { cause?: unknown }) {
    super(message, 500, { code: "DATABASE_ERROR", cause: options?.cause }); this.name = "DatabaseError";
  }
}
export class AppError extends NodraError {
  constructor(message: string, httpStatus = 500, code = "APPLICATION_ERROR") {
    super(message, httpStatus, { code }); this.name = "AppError";
  }
}

/** Build a safe API error body; never expose unknown exception messages or causes. */
export function serializeError(error: unknown, requestId?: string): ErrorJSON {
  if (error instanceof NodraError) return requestId ? { ...error.toJSON(), requestId } : error.toJSON();
  if (error && typeof error === "object" && "name" in error) {
    const value = error as { name?: unknown; message?: unknown };
    const name = typeof value.name === "string" ? value.name : "Error";
    const message = typeof value.message === "string" ? value.message : "Request failed";
    if (name === "PermissionError") return { type: name, code: "PERMISSION_DENIED", message, httpStatus: 403, ...(requestId ? { requestId } : {}) };
    if (name === "StaleDocumentError" || name === "DocStatusError" || name === "WorkflowExecutionError") {
      return { type: name, code: "INVALID_STATE", message, httpStatus: 409, ...(requestId ? { requestId } : {}) };
    }
  }
  return { type: "InternalServerError", code: "INTERNAL_ERROR", message: "An unexpected error occurred", httpStatus: 500, ...(requestId ? { requestId } : {}) };
}


/** Trusted server-side diagnostics. Never send this object to API consumers. */
export function formatErrorDiagnostic(error: unknown, requestId?: string): ErrorDiagnostic {
  const safe = serializeError(error, requestId);
  if (!(error instanceof Error)) return safe;
  const source = getErrorSource(error);
  const cause = error.cause instanceof Error ? {
    type: error.cause.name || "Error",
    message: error.cause.message,
    ...(getErrorSource(error.cause) ? { source: getErrorSource(error.cause) } : {}),
    ...(error.cause.stack ? { stack: error.cause.stack } : {}),
  } : undefined;
  return { ...safe, ...(source ? { source } : {}), ...(error.stack ? { stack: error.stack } : {}), ...(cause ? { cause } : {}) };
}
