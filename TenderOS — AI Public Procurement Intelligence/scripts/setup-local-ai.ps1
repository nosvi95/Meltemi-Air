# TenderOS - zero-cost local AI setup for Windows (Ollama).
# Usage (from the project folder):  npm run setup:local-ai
#   or: powershell -ExecutionPolicy Bypass -File scripts\setup-local-ai.ps1 [-Model qwen2.5:7b] [-NoEmbeddings]
param(
  [string]$Model = "",
  [switch]$NoEmbeddings
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root ".env.local"

function Have($cmd) { return [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

Write-Host "== TenderOS local AI setup ==" -ForegroundColor Cyan

# 1. Ollama
if (-not (Have "ollama")) {
  if (Have "winget") {
    Write-Host "Installing Ollama with winget..."
    winget install -e --id Ollama.Ollama --accept-source-agreements --accept-package-agreements
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
  }
  if (-not (Have "ollama")) {
    Write-Host "Please install Ollama from https://ollama.com/download , then run this script again." -ForegroundColor Yellow
    exit 1
  }
}

# Make sure the Ollama server is running.
$running = $false
try { Invoke-RestMethod -Uri "http://localhost:11434/api/version" -TimeoutSec 3 | Out-Null; $running = $true } catch {}
if (-not $running) {
  Write-Host "Starting Ollama..."
  Start-Process -FilePath "ollama" -ArgumentList "serve" -WindowStyle Hidden
  for ($i = 0; $i -lt 20 -and -not $running; $i++) {
    Start-Sleep -Seconds 1
    try { Invoke-RestMethod -Uri "http://localhost:11434/api/version" -TimeoutSec 3 | Out-Null; $running = $true } catch {}
  }
  if (-not $running) { Write-Host "Could not reach Ollama on http://localhost:11434" -ForegroundColor Red; exit 1 }
}

# 2. Choose a model that fits this computer's memory.
$ramGb = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)
if (-not $Model) {
  if ($ramGb -lt 12) { $Model = "qwen2.5:3b" }
  elseif ($ramGb -lt 24) { $Model = "qwen2.5:7b" }
  else { $Model = "qwen2.5:14b" }
}
$numCtx = if ($ramGb -lt 12) { 8192 } else { 16384 }
Write-Host "RAM: $ramGb GB -> model $Model, context $numCtx tokens"

Write-Host "Downloading $Model (several GB, one time only)..."
ollama pull $Model
if ($LASTEXITCODE -ne 0) { Write-Host "Model download failed." -ForegroundColor Red; exit 1 }

$embedModel = ""
if (-not $NoEmbeddings) {
  Write-Host "Downloading multilingual embedding model bge-m3 (about 1.2 GB)..."
  ollama pull bge-m3
  if ($LASTEXITCODE -eq 0) { $embedModel = "bge-m3" } else { Write-Host "Embeddings skipped (keyword search will be used)." -ForegroundColor Yellow }
}

# 3. Write .env.local (keeps any other settings already there).
$settings = [ordered]@{
  "AI_PRIMARY_PROVIDER" = "compatible"
  "AI_COMPAT_PRESET"    = "ollama"
  "AI_COMPAT_MODEL"     = $Model
  "AI_OLLAMA_NUM_CTX"   = "$numCtx"
}
if ($embedModel) { $settings["AI_OLLAMA_EMBED_MODEL"] = $embedModel }

$lines = @()
if (Test-Path $envFile) { $lines = Get-Content $envFile }
$hasSecret = $lines | Where-Object { $_ -match '^SESSION_SECRET=.{32,}' }
$lines = $lines | Where-Object { $line = $_; -not ($settings.Keys | Where-Object { $line -match "^$_=" }) }
if (-not $hasSecret) {
  $lines = $lines | Where-Object { $_ -notmatch '^SESSION_SECRET=' }
  $bytes = New-Object byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $lines += "SESSION_SECRET=" + (($bytes | ForEach-Object { $_.ToString("x2") }) -join "")
}
foreach ($k in $settings.Keys) { $lines += "$k=$($settings[$k])" }
# UTF-8 without BOM so the variables are read correctly.
[IO.File]::WriteAllLines($envFile, [string[]]$lines)

Write-Host ""
Write-Host "Done. Local AI is configured in .env.local" -ForegroundColor Green
Write-Host "Start TenderOS with:  npm run dev   then open http://localhost:3000"
Write-Host "Check quality in Settings -> AI & quality -> Run evaluation."
