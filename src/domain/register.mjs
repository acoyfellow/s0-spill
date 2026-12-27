// Pure clean-room O(1) Context Register combining:
// 1) O(L) 3-regime Surprisal Gate (sheds >=5.5 bits/byte noise)
// 2) Fixed-byte Salient Span Buffer (episodic O(1) store)
// 3) Fixed 128 B Whole-Symbol Bloom SPILL Boundary (fail-closed escalation)

import { classifySpan, extractSymbols } from "./surprisal.mjs";
import { createBloomSpill, BLOOM_BYTES } from "./bloom-spill.mjs";

export function createSpillRegister(opts = {}) {
  const maxBufferBytes = opts.maxBufferBytes ?? 2048; // fixed O(1) episodic budget
  const tauNoise = opts.tauNoise ?? 5.5;
  const spans = [];
  let bufferBytes = 0;
  const bloom = createBloomSpill();
  const counters = {
    ingested: 0,
    shedNoise: 0,
    keptSalient: 0,
    evictedToBloom: 0,
    bytesShed: 0,
    bytesTotalIn: 0
  };

  function ingest(text, meta = {}) {
    const c = classifySpan(text, { tauNoise });
    counters.ingested++;
    counters.bytesTotalIn += c.bytes;

    if (c.regime === "NOISE_SHED") {
      counters.shedNoise++;
      counters.bytesShed += c.bytes;
      return { action: "NOISE_SHED", ...c };
    }

    if (c.regime === "BOILERPLATE_EVICT") {
      for (const sym of c.symbols) bloom.add(sym);
      counters.evictedToBloom++;
      return { action: "BOILERPLATE_EVICT", ...c };
    }

    // Keep in fixed-budget episodic buffer; evict oldest spans into 128 B Bloom if over cap
    const entry = { text, bytes: c.bytes, entropy: c.entropy, symbols: c.symbols, meta };
    spans.push(entry);
    bufferBytes += c.bytes;
    counters.keptSalient++;

    const evicted = [];
    while (bufferBytes > maxBufferBytes && spans.length > 1) {
      const old = spans.shift();
      bufferBytes -= old.bytes;
      for (const sym of old.symbols) bloom.add(sym);
      counters.evictedToBloom++;
      evicted.push({ bytes: old.bytes, symbols: old.symbols.length });
    }

    return {
      action: "SALIENT_KEEP",
      ...c,
      evictedCount: evicted.length,
      bufferBytes,
      bloom: bloom.stats()
    };
  }

  function query(question) {
    const qSyms = extractSymbols(question);
    // Symbols currently resident in active O(1) buffer do NOT need spill
    const resident = new Set();
    for (const sp of spans) for (const sym of sp.symbols) resident.add(sym);
    const missingFromBuffer = qSyms.filter((s) => !resident.has(s));
    const check = bloom.checkQuery(missingFromBuffer);
    return {
      question,
      querySymbols: qSyms,
      residentHits: qSyms.filter((s) => resident.has(s)),
      ...check,
      registerBytes: bufferBytes + BLOOM_BYTES,
      activeSpans: spans.length
    };
  }

  function activeContext() {
    return spans.map((s) => s.text).join("\n");
  }

  function status() {
    return {
      ok: true,
      maxBufferBytes,
      bufferBytes,
      bloomBytes: BLOOM_BYTES,
      totalRegisterBytes: bufferBytes + BLOOM_BYTES,
      activeSpans: spans.length,
      counters,
      bloom: bloom.stats()
    };
  }

  return { ingest, query, activeContext, status };
}
