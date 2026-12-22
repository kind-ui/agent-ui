/** The error categories A2UI's conformance suites name, each a family of wire error codes. */
export type ErrorCategory =
  "ValidationError" | "IntegrityError" | "RecursionError" | "CatalogError" | "ExpressionError" | "DataError";

const CODES: Record<ErrorCategory, string> = {
  ValidationError: "VALIDATION_FAILED",
  IntegrityError: "INTEGRITY_ERROR",
  RecursionError: "RECURSION_LIMIT_EXCEEDED",
  CatalogError: "CATALOG_NOT_FOUND",
  ExpressionError: "EXPRESSION_ERROR",
  DataError: "DATA_ERROR",
};

/** A rejected message, a failed expression or a catalog that can't load, with the code a renderer reports. */
export class GenuiError extends Error {
  readonly code: string;
  surfaceId?: string;
  path?: string;

  constructor(
    readonly category: ErrorCategory,
    message: string,
    code?: string,
  ) {
    super(message);
    this.code = code ?? CODES[category];
  }
}
