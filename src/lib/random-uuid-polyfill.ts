/**
 * crypto.randomUUID exists only in secure contexts (HTTPS or localhost). Opening
 * the dev server from another device or by its network address
 * (http://192.168.x.x:8080) is not a secure context, so every call threw
 * "crypto.randomUUID is not a function" and the typing test and lessons crashed.
 * crypto.getRandomValues works everywhere, so build the same RFC 4122 v4 id from it.
 */
export function randomUUIDFallback(): `${string}-${string}-${string}-${string}-${string}` {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function installRandomUUIDPolyfill(target: Crypto | undefined = globalThis.crypto): void {
  if (!target || typeof target.randomUUID === "function" || typeof target.getRandomValues !== "function") return;
  Object.defineProperty(target, "randomUUID", { value: randomUUIDFallback, configurable: true, writable: true });
}

installRandomUUIDPolyfill();
