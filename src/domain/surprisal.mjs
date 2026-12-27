// Pure clean-room O(L) 3-regime Shannon byte-entropy surprisal gate.
// Zero node: imports. Standard textbook information theory (Shannon 1948).

export const DEFAULT_TAU_NOISE = 5.5; // bits/byte ceiling for incompressible noise
export const DEFAULT_TAU_LOW = 1.8;   // bits/byte floor for repetitive boilerplate

export function shannonEntropyBitsPerByte(text) {
  const bytes = new TextEncoder().encode(String(text || ""));
  if (bytes.length === 0) return 0;
  const counts = new Uint32Array(256);
  for (let i = 0; i < bytes.length; i++) counts[bytes[i]]++;
  let h = 0;
  const n = bytes.length;
  for (let i = 0; i < 256; i++) {
    const c = counts[i];
    if (c === 0) continue;
    const p = c / n;
    h -= p * Math.log2(p);
  }
  return h;
}

export function extractSymbols(text) {
  const s = String(text || "");
  const out = new Set();
  // Identifiers, snake_case, camelCase, UUIDs, numbers/codes >= 4 chars
  const re = /\b[A-Za-z_][A-Za-z0-9_-]{3,}\b|\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b|\b\d{4,}\b/g;
  let m;
  while ((m = re.exec(s)) !== null) {
    const tok = m[0];
    if (!STOPWORDS.has(tok.toLowerCase())) out.add(tok);
  }
  return [...out];
}

const STOPWORDS = new Set([
  "this", "that", "with", "from", "have", "were", "been", "they", "them",
  "their", "what", "when", "where", "which", "while", "will", "would",
  "could", "should", "about", "there", "these", "those", "into", "over",
  "after", "before", "under", "again", "still", "just", "only", "also",
  "more", "most", "some", "such", "very", "than", "then", "here", "both"
]);

export function classifySpan(text, opts = {}) {
  const tauNoise = opts.tauNoise ?? DEFAULT_TAU_NOISE;
  const tauLow = opts.tauLow ?? DEFAULT_TAU_LOW;
  const entropy = shannonEntropyBitsPerByte(text);
  const symbols = extractSymbols(text);
  const bytes = new TextEncoder().encode(String(text || "")).length;
  // High-entropy random/base64/cipher noise: >= 5.5 bits/byte and low structured prose ratio
  if (entropy >= tauNoise && bytes >= 48) {
    return { regime: "NOISE_SHED", entropy: Number(entropy.toFixed(4)), bytes, symbols: [] };
  }
  if (entropy <= tauLow && symbols.length <= 1) {
    return { regime: "BOILERPLATE_EVICT", entropy: Number(entropy.toFixed(4)), bytes, symbols };
  }
  return { regime: "SALIENT_CANDIDATE", entropy: Number(entropy.toFixed(4)), bytes, symbols };
}
