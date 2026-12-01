#!/usr/bin/env bash
# TenderOS - zero-cost local AI setup for macOS / Linux (Ollama).
# Usage (from the project folder): bash scripts/setup-local-ai.sh [model]
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v ollama >/dev/null 2>&1; then
  echo "Install Ollama first: https://ollama.com/download (macOS app, or 'curl -fsSL https://ollama.com/install.sh | sh' on Linux)"
  exit 1
fi
if ! curl -sf http://localhost:11434/api/version >/dev/null; then
  (ollama serve >/dev/null 2>&1 &) ; sleep 3
fi

if [[ "$(uname)" == "Darwin" ]]; then ram_gb=$(( $(sysctl -n hw.memsize) / 1073741824 )); else ram_gb=$(( $(grep MemTotal /proc/meminfo | awk '{print $2}') / 1048576 )); fi
model="${1:-}"
if [[ -z "$model" ]]; then
  if (( ram_gb < 12 )); then model="qwen2.5:3b"; elif (( ram_gb < 24 )); then model="qwen2.5:7b"; else model="qwen2.5:14b"; fi
fi
num_ctx=$(( ram_gb < 12 ? 8192 : 16384 ))
echo "RAM: ${ram_gb} GB -> model ${model}, context ${num_ctx} tokens"

ollama pull "$model"
embed=""
if ollama pull bge-m3; then embed="bge-m3"; fi

touch .env.local
for k in AI_PRIMARY_PROVIDER AI_COMPAT_PRESET AI_COMPAT_MODEL AI_OLLAMA_NUM_CTX AI_OLLAMA_EMBED_MODEL; do
  grep -v "^${k}=" .env.local > .env.local.tmp || true; mv .env.local.tmp .env.local
done
grep -qE '^SESSION_SECRET=.{32,}' .env.local || { grep -v '^SESSION_SECRET=' .env.local > .env.local.tmp || true; mv .env.local.tmp .env.local; echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env.local; }
{
  echo "AI_PRIMARY_PROVIDER=compatible"
  echo "AI_COMPAT_PRESET=ollama"
  echo "AI_COMPAT_MODEL=${model}"
  echo "AI_OLLAMA_NUM_CTX=${num_ctx}"
  if [[ -n "$embed" ]]; then echo "AI_OLLAMA_EMBED_MODEL=${embed}"; fi
} >> .env.local

echo "Done. Start TenderOS with: npm run dev  -> http://localhost:3000"
