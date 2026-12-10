import { describe, expect, it } from "vitest";
import { installRandomUUIDPolyfill, randomUUIDFallback } from "./random-uuid-polyfill";

describe("randomUUID polyfill", () => {
  it("builds RFC 4122 version 4 ids", () => {
    const ids = new Set(Array.from({ length: 200 }, randomUUIDFallback));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("fills in randomUUID only where it is missing (plain-HTTP network address)", () => {
    const insecure = { getRandomValues: crypto.getRandomValues.bind(crypto) } as unknown as Crypto;
    installRandomUUIDPolyfill(insecure);
    expect(insecure.randomUUID()).toMatch(/^[0-9a-f-]{36}$/);
    const native = () => "native" as `${string}-${string}-${string}-${string}-${string}`;
    const secure = { getRandomValues: crypto.getRandomValues.bind(crypto), randomUUID: native } as unknown as Crypto;
    installRandomUUIDPolyfill(secure);
    expect(secure.randomUUID).toBe(native);
  });
});
