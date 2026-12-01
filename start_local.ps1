$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$EnvFile = Join-Path $RootDir ".env"
$EnvExample = Join-Path $RootDir ".env.example"

if (-not (Test-Path $EnvFile)) {
    Copy-Item $EnvExample $EnvFile
    Write-Host "[INFO] Arquivo .env criado a partir de .env.example. Ajuste DATABASE_URL se necessário." -ForegroundColor Yellow
}

# Carrega variáveis do .env para o processo atual
Get-Content $EnvFile | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
        $parts = $line.Split("=", 2)
        [System.Environment]::SetEnvironmentVariable($parts[0].Trim(), $parts[1].Trim(), "Process")
    }
}

$AppPort = if ($env:APP_PORT) { $env:APP_PORT } else { "8092" }
$BackendPort = if ($env:PORT) { $env:PORT } else { "8080" }

Write-Host "=== Iniciando FilaFácil Go (Local Dev) ===" -ForegroundColor Cyan
Write-Host "Backend API : http://localhost:$BackendPort"
Write-Host "Frontend Web: http://localhost:$AppPort"
Write-Host "Login padrão: admin / admin123"
Write-Host "Pressione Ctrl+C para encerrar ambos os servidores." -ForegroundColor DarkGray

$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"

if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
    Write-Host "[INFO] Instalando dependências do frontend (npm install)..." -ForegroundColor Yellow
    Push-Location $FrontendDir
    npm install
    Pop-Location
}

$backendProc = Start-Process -FilePath "go" -ArgumentList "run", "./cmd/server" -WorkingDirectory $BackendDir -NoNewWindow -PassThru

try {
    Push-Location $FrontendDir
    npm run dev -- --port $AppPort
}
finally {
    Pop-Location -ErrorAction SilentlyContinue
    if ($backendProc -and -not $backendProc.HasExited) {
        Write-Host "`n[INFO] Encerrando backend Go..." -ForegroundColor Yellow
        Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    }
}
