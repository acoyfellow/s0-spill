import { createSpillRegister } from "./domain/register.mjs";
import { classifySpan } from "./domain/surprisal.mjs";
import { BLOOM_BYTES, BLOOM_BITS, SATURATION_BITS } from "./domain/bloom-spill.mjs";

const LLMS_TXT = `# s0-spill · Clean-Room 128 B Bloom SPILL + Surprisal Gate
URL: https://s0-spill.customer0.dev
Repo: https://github.com/acoyfellow/s0-spill
Spore: https://spore.customer0.dev/acoyfellow/s0-spill
License: MIT (clean-room)

## Endpoints
- GET / — Interactive 1,024-bit (128 B) Bloom heatmap + Surprisal gate tester
- POST /api/eval — Body: { spans: string[], query: string, maxBufferBytes?: number }
- POST /mcp — JSON-RPC 2.0 MCP server (tools: spill_eval, spill_entropy)
- GET /status.json — Machine-readable invariants and health
`;

const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>s0-spill · Clean-Room 128 B Bloom SPILL + Surprisal Gate</title>
<style>
  body{margin:0;background:#0c0d11;color:#e8eaed;font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;padding:20px;max-width:940px;margin-inline:auto}
  h1{margin:0 0 4px;font-size:19px;color:#fff} .sub{color:#8b949e;margin-bottom:14px;font-size:12px}
  a{color:#f6821f;text-decoration:none} a:hover{text-decoration:underline}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:10px;margin-bottom:14px}
  .card{background:#151820;border:1px solid #262b38;border-radius:10px;padding:12px;margin-bottom:12px}
  .k{color:#8b949e;font-size:11px;text-transform:uppercase} .v{font-size:18px;font-weight:700;color:#4ade80;margin-top:2px}
  .v.warn{color:#f6821f} .v.bad{color:#f87171}
  textarea,input,button{font:inherit;font-size:12px;border-radius:8px;border:1px solid #303646;background:#0c0d11;color:#fff;padding:8px 10px}
  textarea{width:100%;min-height:110px;box-sizing:border-box} button{background:#f6821f;border-color:#f6821f;color:#0c0d11;font-weight:700;cursor:pointer}
  button.sec{background:#262b38;border-color:#303646;color:#e8eaed}
  .bits{display:grid;grid-template-columns:repeat(64,1fr);gap:2px;margin-top:8px}
  .b{height:8px;border-radius:2px;background:#1f2430} .b.on{background:#f6821f}
  pre{background:#090a0d;border:1px solid #262b38;border-radius:8px;padding:10px;overflow:auto;font-size:11px;margin:10px 0 0;white-space:pre-wrap}
</style></head><body>
<h1>s0-spill · Clean-Room 128 B Bloom SPILL + Surprisal Gate</h1>
<div class="sub">MIT clean-room System 0 O(1) context gate · 1,024-bit (128 B) Bloom + 50% fuse + 5.5 bits/byte noise shedder · <a href="https://customer0.dev">customer0.dev</a> · <a href="/llms.txt">/llms.txt</a> · <a href="/status.json">/status.json</a> · <a href="https://github.com/acoyfellow/s0-spill">GitHub</a></div>
<div class="grid" id="stats"></div>
<div class="card">
  <div class="k">1,024-Bit (128 B) Bloom SPILL Register Heatmap (Orange = Evicted Symbol Bit)</div>
  <div class="bits" id="bits"></div>
</div>
<div class="card">
  <div class="k">Context Spans (one per line — includes high-entropy noise + buried UUID)</div>
  <textarea id="spans">Vault clause alpha: release_code_v9 is 9f8c7d6e-1234-4abc-9def-0123456789ab.
aZ9#kL2$mP7!qR4^wX8&vN1*cB6%tY3@hJ5+uD0=fG9#sK2$pM7!rQ4^xW8&nV1*bC6%yT3@jH5+dU0=gF9#kS2$mP7!qR4^wX8&vN1*cB6%tY3@hJ5+uD0=fG9#sK2
Thermal policy: max_soc_celsius is 65 degrees on airgapped R36S.
Active local node: imac_lan_port is 8091 serving Qwen3-8B-IQ4_XS.</textarea>
  <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
    <input id="q" style="flex:1;min-width:220px" value="What is release_code_v9?">
    <button onclick="run()">Run Gate</button>
    <button class="sec" onclick="setQ('What is imac_lan_port?')">Test Resident (O(1))</button>
    <button class="sec" onclick="setQ('What is release_code_v9?')">Test Evicted UUID (SPILL)</button>
  </div>
  <pre id="out">Ready.</pre>
</div>
<script>
function setQ(v){ document.getElementById('q').value = v; run(); }
async function run(){
  const spans = document.getElementById('spans').value.split(/\\n/).map(s=>s.trim()).filter(Boolean);
  const query = document.getElementById('q').value;
  const r = await fetch('/api/eval', { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({ spans, query, maxBufferBytes: 180 }) }).then(x=>x.json());
  const vcls = r.verdict === 'SERVE_S0_LOCAL' ? '' : (r.verdict === 'GLOBAL_SPILL' ? 'bad' : 'warn');
  document.getElementById('stats').innerHTML = [
    ['Verdict', r.verdict, vcls],
    ['Bloom Size', '128 B (1,024 b)', ''],
    ['Popcount Fuse', r.bloom.popcount + '/512 (' + (r.bloom.fillRatio * 100).toFixed(1) + '%)', r.bloom.saturated ? 'bad' : ''],
    ['Noise Shed', r.counters.shedNoise + ' spans', '']
  ].map(([k,v,c])=>'<div class="card" style="margin:0"><div class="k">'+k+'</div><div class="v '+c+'">'+v+'</div></div>').join('');
  let h = '';
  for (let i = 0; i < r.bloom.hex.length; i += 2) {
    const byte = parseInt(r.bloom.hex.slice(i, i + 2), 16);
    for (let b = 0; b < 8; b++) h += '<div class="b ' + ((byte & (1 << b)) ? 'on' : '') + '"></div>';
  }
  document.getElementById('bits').innerHTML = h;
  document.getElementById('out').textContent = JSON.stringify(r, null, 2);
}
run();
</script></body></html>`;

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*" }
  });
}

function evalSpill(body = {}) {
  const spans = Array.isArray(body.spans) ? body.spans : [];
  const query = String(body.query || "");
  const maxBufferBytes = Number(body.maxBufferBytes) > 0 ? Number(body.maxBufferBytes) : 180;
  const reg = createSpillRegister({ maxBufferBytes });
  const trace = spans.map((s) => reg.ingest(String(s)));
  const q = reg.query(query);
  const st = reg.status();
  return { ...q, counters: st.counters, bloom: st.bloom, bufferBytes: st.bufferBytes, maxBufferBytes, trace };
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const p = url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type" } });
    }
    if (request.method === "GET" && (p === "/" || p === "/index.html")) {
      return new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8" } });
    }
    if (request.method === "GET" && p === "/llms.txt") {
      return new Response(LLMS_TXT, { headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    if (request.method === "GET" && p === "/status.json") {
      return jsonResp({
        ok: true,
        service: "s0-spill",
        license: "MIT",
        cleanRoom: true,
        bloomBytes: BLOOM_BYTES,
        bloomBits: BLOOM_BITS,
        saturationFuseBits: SATURATION_BITS,
        tauNoiseBitsPerByte: 5.5,
        endpoints: ["/", "/api/eval", "/mcp", "/llms.txt", "/status.json"]
      });
    }
    if (request.method === "POST" && p === "/api/eval") {
      const body = await request.json().catch(() => ({}));
      return jsonResp({ ok: true, ...evalSpill(body) });
    }
    if (request.method === "POST" && p === "/mcp") {
      const rpc = await request.json().catch(() => ({}));
      const id = rpc.id ?? null;
      if (rpc.method === "initialize") {
        return jsonResp({ jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", serverInfo: { name: "s0-spill", version: "0.1.0" }, capabilities: { tools: {} } } });
      }
      if (rpc.method === "tools/list") {
        return jsonResp({
          jsonrpc: "2.0", id,
          result: {
            tools: [
              { name: "spill_eval", description: "Run O(1) Surprisal + 128 B Bloom SPILL evaluation over spans and query.", inputSchema: { type: "object", properties: { spans: { type: "array", items: { type: "string" } }, query: { type: "string" }, maxBufferBytes: { type: "number" } }, required: ["spans", "query"] } },
              { name: "spill_entropy", description: "Classify a single span via Shannon byte-entropy surprisal gate.", inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] } }
            ]
          }
        });
      }
      if (rpc.method === "tools/call") {
        const name = rpc.params?.name;
        const args = rpc.params?.arguments || {};
        if (name === "spill_eval") {
          return jsonResp({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(evalSpill(args)) }] } });
        }
        if (name === "spill_entropy") {
          return jsonResp({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(classifySpan(args.text || "")) }] } });
        }
        return jsonResp({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } }, 400);
      }
      return jsonResp({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } }, 400);
    }
    return jsonResp({ ok: false, error: "not_found" }, 404);
  }
};
