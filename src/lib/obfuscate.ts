// Simple XOR-based URL-safe ID obfuscation
// Not cryptographic — purpose is to hide raw UUIDs/IDs in URLs

const KEY = "WMS-SPS";

function xorBytes(input: Uint8Array): Uint8Array {
  const key = new TextEncoder().encode(KEY);
  return input.map((b, i) => b ^ key[i % key.length]);
}

export function encodeId(id: string): string {
  const bytes = new TextEncoder().encode(id);
  const xored = xorBytes(bytes);
  // return btoa(String.fromCharCode(...xored))
  return btoa(String.fromCharCode(...Array.from(xored)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "");
}

export function decodeId(encoded: string): string {
  try {
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    return new TextDecoder().decode(xorBytes(bytes));
  } catch {
    return encoded; // fallback: return as-is if decode fails
  }
}
