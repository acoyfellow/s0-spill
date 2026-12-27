#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "=== 1. Zero node: imports in src/domain/ ==="
if grep -rnE "from ['\"]node:|require\(" "$ROOT/src/domain/"; then
  echo "FAIL: node: import found"
  exit 1
fi
echo "PASS: zero node: imports"

echo "=== 2. Clean-room 128 B Bloom SPILL + Surprisal Gate + Worker proofs ==="
ROOT="$ROOT" node --input-type=module << 'EOF'
const ROOT = process.env.ROOT;
const { classifySpan } = await import(`${ROOT}/src/domain/surprisal.mjs`);
const { createBloomSpill, BLOOM_BYTES, BLOOM_BITS, SATURATION_BITS } = await import(`${ROOT}/src/domain/bloom-spill.mjs`);
const { createSpillRegister } = await import(`${ROOT}/src/domain/register.mjs`);
const worker = (await import(`${ROOT}/src/worker.mjs`)).default;

let pass = 0;
function assert(cond, msg) {
  if (!cond) { console.error("FAIL:", msg); process.exit(1); }
  pass++;
  console.log(`  PASS [${pass}]: ${msg}`);
}

// 1. Exact 128 B Bloom geometry
const b0 = createBloomSpill();
assert(b0.bytes === 128 && b0.bitsCount === 1024 && BLOOM_BYTES === 128 && BLOOM_BITS === 1024, "Bloom SPILL register is exact 128 B (1,024 bits)");

// 2. Noise shedding (>= 5.5 bits/byte random alphabet)
let x = 0x12345678;
const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/!@#$%^&*()-_=+[]{}|;:,.<>?";
let noise = "";
for (let i = 0; i < 256; i++) {
  x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
  noise += chars[x % chars.length];
}
const cNoise = classifySpan(noise);
assert(cNoise.regime === "NOISE_SHED" && cNoise.entropy >= 5.5, `Incompressible noise shed (${cNoise.entropy} bits/byte >= 5.5)`);

// 3. Real code & prose never false-shed
const codeSpan = "export function verifyReceipt(chain, secretKey) { return chain.every(r => r.hash === sha256(r.prev)); }";
const proseSpan = "Section 4.2: The buyer shall remit payment of 45000 dollars within thirty business days of delivery.";
assert(classifySpan(codeSpan).regime === "SALIENT_CANDIDATE", `Code span retained (${classifySpan(codeSpan).entropy} bits/byte)`);
assert(classifySpan(proseSpan).regime === "SALIENT_CANDIDATE", `Prose span retained (${classifySpan(proseSpan).entropy} bits/byte)`);

// 4. O(1) register bounds + Bloom spill
const reg = createSpillRegister({ maxBufferBytes: 160 });
reg.ingest("Contract alpha: buried token UUID 9f8c7d6e-1234-4abc-9def-0123456789ab authorizes release.");
reg.ingest(noise);
reg.ingest("Policy beta: fallback_route_v2 is disabled when thermal_guard_c exceeds 65.");
reg.ingest("Policy gamma: active_model_id is Qwen3-8B-IQ4_XS running on loopback 8081.");
reg.ingest("Policy delta: latest_status_code is GREEN_OK_2026.");
const st = reg.status();
assert(st.counters.shedNoise === 1, "100% noise span shed before entering register");
assert(st.bufferBytes <= 160, `Active buffer strictly bounded O(1): ${st.bufferBytes} B <= 160 B`);
assert(st.bloomBytes === 128, "Bloom boundary strictly 128 B");

// 5-7. Resident local vs Evicted UUID & logic flip escalation
const qLocal = reg.query("What is latest_status_code?");
assert(qLocal.verdict === "SERVE_S0_LOCAL" && !qLocal.escalate, "Resident symbol served O(1) locally");
const qUuid = reg.query("Check 9f8c7d6e-1234-4abc-9def-0123456789ab authorization.");
assert(qUuid.verdict === "SPILL_ESCALATE" && qUuid.escalate, "Evicted UUID caught -> SPILL_ESCALATE");
const qFlip = reg.query("Is fallback_route_v2 enabled?");
assert(qFlip.verdict === "SPILL_ESCALATE" && qFlip.escalate, "Evicted logic symbol caught -> SPILL_ESCALATE");

// 8. Decoy FPR across 200 unseen symbols
let decoyHits = 0;
for (let i = 0; i < 200; i++) if (reg.query(`Inspect unseen_decoy_token_${i}_xyz`).escalate) decoyHits++;
assert(decoyHits <= 2, `Decoy FPR ultra-low: ${decoyHits}/200`);

// 9. 50% popcount fuse -> GLOBAL_SPILL
const sat = createBloomSpill();
for (let i = 0; i < 300; i++) sat.add(`evicted_sym_${i}`);
assert(sat.popcount() >= SATURATION_BITS && sat.isSaturated(), `50% popcount fuse tripped (${sat.popcount()}/1024)`);
assert(sat.checkQuery(["brand_new_symbol"]).verdict === "GLOBAL_SPILL", "Saturated Bloom fails closed -> GLOBAL_SPILL");

// 10-14. Worker routes: /, /status.json, /llms.txt, /api/eval, /mcp
const rHome = await worker.fetch(new Request("https://s0-spill.customer0.dev/"));
assert(rHome.status === 200 && (await rHome.text()).includes("1,024-Bit"), "GET / returns interactive UI");
const rStat = await (await worker.fetch(new Request("https://s0-spill.customer0.dev/status.json"))).json();
assert(rStat.ok === true && rStat.bloomBytes === 128 && rStat.cleanRoom === true, "GET /status.json valid");
const rLlms = await worker.fetch(new Request("https://s0-spill.customer0.dev/llms.txt"));
assert(rLlms.status === 200 && (await rLlms.text()).includes("s0-spill"), "GET /llms.txt valid");
const rEval = await (await worker.fetch(new Request("https://s0-spill.customer0.dev/api/eval", {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ spans: ["Vault: code_v9 is 9f8c7d6e-1234-4abc-9def-0123456789ab.", noise, "Active: imac_lan_port is 8091."], query: "What is code_v9?", maxBufferBytes: 40 })
}))).json();
assert(rEval.ok === true && rEval.verdict === "SPILL_ESCALATE" && rEval.counters.shedNoise === 1, "POST /api/eval valid");
const rMcp = await (await worker.fetch(new Request("https://s0-spill.customer0.dev/mcp", {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })
}))).json();
assert(Array.isArray(rMcp.result?.tools) && rMcp.result.tools.length === 2, "POST /mcp tools/list returns 2 tools");

console.log(`ALL ${pass}/${pass} CLEAN-ROOM + WORKER PROOFS PASSED`);
EOF