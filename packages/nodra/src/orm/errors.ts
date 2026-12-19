/**
 * ORM-specific lifecycle and persistence errors.
 */

export class PermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermissionError";
  }
}

/** Someone else saved this document after you loaded it. */
export class StaleDocumentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StaleDocumentError";
  }
}

export class DocStatusError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DocStatusError";
  }
}
