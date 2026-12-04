import { describe, expect, it, vi } from "vitest";
import { API_VERSION, requireApiVersion, ServiceError, serviceErrorCode } from "@/lib/api-contract";
import { fetchDatabase, isRetryableDatabaseRead } from "@/lib/database-transport";
import { logService } from "@/lib/service-logging.server";

describe("service version and errors", () => {
  it("accepts v1 and legacy callers and rejects unsupported versions", () => {
    expect(() => requireApiVersion(API_VERSION)).not.toThrow();
    expect(() => requireApiVersion(null)).not.toThrow();
    expect(() => requireApiVersion("2")).toThrow(ServiceError);
  });
  it("categorizes authentication, permission, validation and unknown failures", () => {
    expect(serviceErrorCode(new Error("Unauthorized: Invalid token"))).toBe("UNAUTHENTICATED");
    expect(serviceErrorCode(new Error("Access denied"))).toBe("FORBIDDEN");
    expect(serviceErrorCode(new ServiceError("CONFLICT", "Stale"))).toBe("CONFLICT");
    expect(serviceErrorCode(new Error("secret provider details"))).toBe("INTERNAL");
  });
});

describe("safe database retries", () => {
  const url = "https://database.example/rest/v1/student_fees";
  it("retries transient reads and stops after three attempts", async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 503 }));
    const wait = vi.fn(async () => {});
    const result = await fetchDatabase(url, undefined, { fetch: transport, wait });
    expect(result.status).toBe(503);
    expect(transport).toHaveBeenCalledTimes(3);
    expect(wait).toHaveBeenCalledTimes(2);
  });
  it("never replays writes or RPCs, even if they fail", async () => {
    for (const [path, method] of [[url, "POST"], [url, "PATCH"], [url, "DELETE"], ["https://database.example/rest/v1/rpc/write_school_configuration", "GET"], ["https://database.example/auth/v1/token", "POST"]]) {
      if (!path || !method) throw new Error("Missing test case");
      const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 503 }));
      await fetchDatabase(path, { method }, { fetch: transport, wait: async () => {} });
      expect(transport).toHaveBeenCalledTimes(1);
    }
  });
  it("does not retry access denials", async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 403 }));
    await fetchDatabase(url, undefined, { fetch: transport, wait: async () => {} });
    expect(transport).toHaveBeenCalledTimes(1);
  });
  it("recovers transient network reads but never retries ambiguous write failures", async () => {
    const read = vi.fn<typeof fetch>().mockRejectedValueOnce(new TypeError("Network failure")).mockResolvedValue(new Response(null, { status: 200 }));
    expect((await fetchDatabase(url, undefined, { fetch: read, wait: async () => {} })).status).toBe(200);
    expect(read).toHaveBeenCalledTimes(2);
    const write = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Network failure"));
    await expect(fetchDatabase(url, { method: "POST" }, { fetch: write, wait: async () => {} })).rejects.toThrow("Network failure");
    expect(write).toHaveBeenCalledTimes(1);
  });
  it("honors aborts and recognizes HEAD reads", async () => {
    expect(isRetryableDatabaseRead(url, { method: "HEAD" })).toBe(true);
    const controller = new AbortController();
    controller.abort(new Error("Cancelled"));
    const transport = vi.fn<typeof fetch>();
    await expect(fetchDatabase(url, { signal: controller.signal }, { fetch: transport, wait: async () => {} })).rejects.toThrow("Cancelled");
    expect(transport).not.toHaveBeenCalled();
  });
});

describe("privacy-safe logging", () => {
  it("drops undeclared data even if passed by a caller", () => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    const entry = { event: "service.failed" as const, requestId: "request-1", code: "INTERNAL" as const, password: "must-not-be-logged", token: "must-not-be-logged", payload: { email: "private" } };
    logService(entry);
    const output = String(spy.mock.calls[0]?.[0]);
    expect(JSON.parse(output)).toMatchObject({ requestId: "request-1", code: "INTERNAL" });
    expect(output).not.toContain("must-not-be-logged");
    expect(output).not.toContain("private");
    spy.mockRestore();
  });
});