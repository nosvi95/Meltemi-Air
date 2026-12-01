# Zero-Cost MVP (local LLM)

Goal: run TenderOS with real AI analysis for **€0/month**, with confidential documents never leaving your own computer.

## What runs where
| Piece | Zero-cost choice | Notes |
|---|---|---|
| App + database + files | Your own computer (`npm run dev` or `npm run build && npm start`) | Local file store in `.data/` — back it up |
| LLM | **Ollama** + an open model (default `qwen2.5:7b`) | Free, runs offline, nothing sent to third parties |
| Embeddings (search) | Ollama + `bge-m3` (multilingual) | Optional; keyword search (BM25) is used without it |
| Tender sources | TED API (free), manual import from ΕΣΗΔΗΣ/ΚΗΜΔΗΣ | |
| Email | In-app notifications only | Resend's free tier (3,000/month) can be added later |
| Analytics | Built-in Analytics page | PostHog free tier optional |

## Setup (Windows)
```powershell
cd meltemi-air\TenderOS*
npm install
npm run setup:local-ai     # installs Ollama (via winget), picks a model for your RAM, writes .env.local
npm run dev                # http://localhost:3000
```
macOS/Linux: `npm run setup:local-ai:unix`.

The script picks a model by memory: under 12 GB RAM `qwen2.5:3b` (8k context); 12–24 GB `qwen2.5:7b` (16k); 24 GB+ `qwen2.5:14b`. Override with `-Model <name>`. Other good multilingual options worth evaluating on Greek tenders include the Gemma and newer Qwen families. Pick using **Settings → AI & quality → Run evaluation**, not by reputation.

### Manual alternative
1. Install Ollama from https://ollama.com/download
2. `ollama pull qwen2.5:7b` and (optional) `ollama pull bge-m3`
3. Add to `.env.local`:
   ```
   AI_PRIMARY_PROVIDER=compatible
   AI_COMPAT_PRESET=ollama
   AI_COMPAT_MODEL=qwen2.5:7b
   AI_OLLAMA_NUM_CTX=16384
   AI_OLLAMA_EMBED_MODEL=bge-m3
   ```

## How TenderOS handles small local models
- **Context window.** Ollama's default window can be as small as 4k tokens, and longer prompts are truncated *silently*. TenderOS calls Ollama's native API with an explicit `num_ctx`, sizes each batch to fit, and if a prompt still fills the window it stops and reports it. The deterministic engine then takes over, so nothing is silently lost.
- **Structured output.** The JSON schema is passed to Ollama (`format`), and the output is validated afterwards.
- **No invented requirements.** Any item whose quote isn't found on the cited page is discarded, so a weaker model yields *fewer* findings, not false ones.
- **Long timeouts.** CPU-only machines can take minutes per batch; the default timeout is 15 minutes (`AI_COMPAT_TIMEOUT_MS`).

## Realistic expectations
- **Speed:** with a GPU, a 7B model analyses a typical tender in about a minute. On CPU only, expect several minutes per document; the upload screen waits until analysis finishes. Rough estimate; measure on your hardware.
- **Quality:** small open models are noticeably weaker than paid frontier models, especially on Greek legal text. The rule-based extractor still runs as a safety net, and every item is shown for human review.
- **Hardware:** 16 GB RAM is a comfortable minimum for a 7B model; a GPU with 8 GB+ VRAM makes it much faster.

## Letting pilot users in, still at €0
| Option | Cost | Trade-off |
|---|---|---|
| Run on your own PC + **Cloudflare quick tunnel** (`cloudflared tunnel --url http://localhost:3000`) | Free, no account | Random `trycloudflare.com` URL that changes each run; no uptime guarantee; your PC must stay on. Fine for demos and a few pilot users. |
| Your own PC + Cloudflare Tunnel with your domain | Free tunnel; domain ~€10–15/year | Stable address; PC must stay on |
| Oracle Cloud Always Free (Arm VM) | Free | Reportedly reduced in 2026 to about 2 CPUs / 12 GB RAM for free accounts: enough for the app plus a 3B model on CPU, slowly. Verify the current limits before relying on it. |

Before real customers use a tunnelled instance: run production mode (`npm run build && npm start`, `SESSION_SECRET` set — the setup script writes one), keep Windows updated, and back up `.data/` regularly.

## When to move beyond €0
When pilots depend on it daily (uptime matters) or documents get long and slow on CPU. The next step is a small EU server (≈€5–8/month) — see the deployment notes in README — keeping Ollama for privacy or switching to a low-cost API model.
