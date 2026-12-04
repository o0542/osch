import { createMiddleware } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { API_VERSION, requireApiVersion, serviceErrorCode } from "./api-contract";
import { logService } from "./service-logging.server";

/** Shared RPC observability; preserves all domain/authorization middleware. */
export const apiMiddleware = createMiddleware({ type: "function" })
  .client(async ({ next }) => next({ headers: { "X-API-Version": API_VERSION } }))
  .server(async ({ next }) => {
    const requestId = crypto.randomUUID();
    const started = performance.now();
    setResponseHeader("X-Request-ID", requestId);
    setResponseHeader("X-API-Version", API_VERSION);
    setResponseHeader("Cache-Control", "no-store");
    try {
      requireApiVersion(getRequestHeader("X-API-Version") ?? null);
      const result = await next();
      logService({ event: "service.completed", requestId, durationMs: Math.round(performance.now() - started) });
      return result;
    } catch (error) {
      logService({ event: "service.failed", requestId, code: serviceErrorCode(error), durationMs: Math.round(performance.now() - started) });
      // Existing user-facing business errors and redirects retain their semantics.
      throw error;
    }
  });