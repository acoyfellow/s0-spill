// Pure clean-room 128-byte (1,024-bit) Whole-Symbol Bloom SPILL Boundary.
// Zero node: imports. Standard Kirsch-Mitzenmacher double hashing (FNV-1a + DJB2, k=4)
// with a hard 50% popcount saturation fuse (popcount >= 512 -> GLOBAL_SPILL fail-closed).

export const BLOOM_BYTES = 128;
export const BLOOM_BITS = 1024;
export const BLOOM_K = 4;
export const SATURATION_BITS = 512; // 50% fuse

function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function djb2_32(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = (((h << 5) + h) ^ str.charCodeAt(i)) >>> 0;
  }
  return h >>> 0;
}

const POP4 = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

export function createBloomSpill() {
  const bits = new Uint8Array(BLOOM_BYTES);
  let insertedSymbols = 0;

  function positions(sym) {
    const key = String(sym);
    const h1 = fnv1a32(key);
    const h2 = djb2_32(key) | 1; // odd step guarantees full cycle mod 1024
    const pos = new Uint16Array(BLOOM_K);
    for (let i = 0; i < BLOOM_K; i++) {
      pos[i] = (h1 + i * h2) & (BLOOM_BITS - 1);
    }
    return pos;
  }

  function popcount() {
    let c = 0;
    for (let i = 0; i < BLOOM_BYTES; i++) {
      const b = bits[i];
      c += POP4[b & 0xf] + POP4[b >> 4];
    }
    return c;
  }

  function isSaturated() {
    return popcount() >= SATURATION_BITS;
  }

  function add(symbol) {
    const pos = positions(symbol);
    for (let i = 0; i < BLOOM_K; i++) {
      const bit = pos[i];
      bits[bit >> 3] |= 1 << (bit & 7);
    }
    insertedSymbols++;
    return { saturated: isSaturated(), popcount: popcount() };
  }

  function has(symbol) {
    const pos = positions(symbol);
    for (let i = 0; i < BLOOM_K; i++) {
      const bit = pos[i];
      if ((bits[bit >> 3] & (1 << (bit & 7))) === 0) return false;
    }
    return true;
  }

  function checkQuery(symbols) {
    const pc = popcount();
    if (pc >= SATURATION_BITS) {
      return {
        verdict: "GLOBAL_SPILL",
        escalate: true,
        reason: "BLOOM_SATURATED_50PCT_FUSE",
        popcount: pc,
        matchedSymbols: []
      };
    }
    const matched = [];
    for (const sym of symbols) {
      if (has(sym)) matched.push(sym);
    }
    if (matched.length > 0) {
      return {
        verdict: "SPILL_ESCALATE",
        escalate: true,
        reason: "EVICTED_SYMBOL_HIT",
        popcount: pc,
        matchedSymbols: matched
      };
    }
    return {
      verdict: "SERVE_S0_LOCAL",
      escalate: false,
      reason: "CLEAN_S0_HIT",
      popcount: pc,
      matchedSymbols: []
    };
  }

  function toHex() {
    return Array.from(bits, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  return {
    bytes: BLOOM_BYTES,
    bitsCount: BLOOM_BITS,
    add,
    has,
    popcount,
    isSaturated,
    checkQuery,
    toHex,
    stats: () => ({
      bytes: BLOOM_BYTES,
      bits: BLOOM_BITS,
      popcount: popcount(),
      fillRatio: Number((popcount() / BLOOM_BITS).toFixed(4)),
      saturated: isSaturated(),
      insertedSymbols,
      hex: toHex()
    })
  };
}
