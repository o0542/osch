/** Application service contract. Version applies to RPC services, not URL routes. */
export const API_VERSION = "1";
export type ServiceErrorCode = "UNAUTHENTICATED" | "FORBIDDEN" | "VALIDATION" | "CONFLICT" | "UNAVAILABLE" | "INTERNAL" | "UNSUPPORTED_VERSION";
export class ServiceError extends Error {
  constructor(public readonly code: ServiceErrorCode, message: string) {
    super(message);
    this.name = "ServiceError";
  }
}

export function requireApiVersion(version: string | null) {
  if (version !== null && version !== API_VERSION) {
    throw new ServiceError("UNSUPPORTED_VERSION", "This service version is not supported. Reload the application.");
  }
}

/** Categorize legacy domain errors without exposing their text to logs. */
export function serviceErrorCode(error: unknown): ServiceErrorCode {
  if (error instanceof ServiceError) return error.code;
  if (error instanceof Error) {
    if (/unauthorized|unauthenticated|invalid token/i.test(error.message)) return "UNAUTHENTICATED";
    if (/forbidden|permission|not allowed|access denied/i.test(error.message)) return "FORBIDDEN";
    if (/stale|conflict|already exists/i.test(error.message)) return "CONFLICT";
    if (error.name === "ZodError") return "VALIDATION";
  }
  return "INTERNAL";
}