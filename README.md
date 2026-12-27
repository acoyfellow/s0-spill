# s0-spill · Clean-Room 128 B Bloom SPILL + Surprisal Gate

System 0 (`S0`) O(1) context-memory gate for Cloudflare Workers, offline PWAs, and local edge LLMs.

- **Pure `src/domain/`** (zero `node:` imports, runs identically in Workers, browsers, Bun, and Node)
- **Surprisal Gate (`src/domain/surprisal.mjs`):** Shannon byte-entropy classifier sheds incompressible random/base64/cipher noise (`>= 5.5 bits/byte`) before it enters LLM context.
- **128 B Whole-Symbol Bloom `SPILL` Boundary (`src/domain/bloom-spill.mjs`):** fixed `128 B` (`1,024`-bit, $k=4$ Kirsch-Mitzenmacher FNV-1a + DJB2) bitset records evicted symbols. Trips a hard **50% popcount saturation fuse (`>= 512` bits -> `GLOBAL_SPILL`)** so it fails closed instead of silently hallucinating.
- **O(1) Context Register (`src/domain/register.mjs`):** strictly bounds active episodic context while returning `SERVE_S0_LOCAL`, `SPILL_ESCALATE`, or `GLOBAL_SPILL`.

## Endpoints
- `GET /` — Interactive 1,024-bit Bloom heatmap & live gate tester
- `POST /api/eval` — Evaluate `{ spans, query, maxBufferBytes }`
- `POST /mcp` — JSON-RPC 2.0 MCP endpoint (`spill_eval`, `spill_entropy`)
- `GET /llms.txt` — Machine-readable contract
- `GET /status.json` — Service health & invariants

## Proof
```bash
bash proof/gate.sh
```

## Source
- GitHub: `https://github.com/acoyfellow/s0-spill`
- Spore: `https://spore.customer0.dev/acoyfellow/s0-spill`
- Live: `https://s0-spill.customer0.dev`
