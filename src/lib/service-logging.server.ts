import type { ServiceErrorCode } from "./api-contract";

/** Allowlisted metadata only: never credentials, headers, payloads, or error text. */
export type ServiceLog = {
  event: "service.completed" | "service.failed" | "database.retry" | "request.failed";
  requestId: string;
  durationMs?: number;
  code?: ServiceErrorCode;
  attempt?: number;
  status?: number;
};

export function logService(entry: ServiceLog) {
  const record = {
    timestamp: new Date().toISOString(),
    event: entry.event,
    requestId: entry.requestId,
    ...(entry.durationMs !== undefined ? { durationMs: entry.durationMs } : {}),
    ...(entry.code !== undefined ? { code: entry.code } : {}),
    ...(entry.attempt !== undefined ? { attempt: entry.attempt } : {}),
    ...(entry.status !== undefined ? { status: entry.status } : {}),
  };
  console.info(JSON.stringify(record));
}