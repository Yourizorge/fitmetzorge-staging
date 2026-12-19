# Start de duurzame LOKALE FitMetZorge-app op http://127.0.0.1:18780
# Opslag: echte lokale PostgreSQL 17 (Windows-service fmz-postgres17, 127.0.0.1:5433),
# database fmz_staging_lokaal. Alleen synthetische accounts; lokale testlogin (geen Supabase Auth).
# Het wachtwoord van de database wordt tijdens het starten gelezen uit
# ..\..\_lokaal\postgres-lokaal.env en nergens opgeslagen of getoond.
# Stoppen: Ctrl+C in dit venster (de backend stopt automatisch mee).
$ErrorActionPreference = 'Stop'
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
$port = 18780
$dir = Join-Path $PSScriptRoot '_offline\phase6e_server_v1'

if (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) {
    Write-Host "Poort $port is al in gebruik. Draait de lokale app al? Stop die eerst." -ForegroundColor Red
    exit 1
}
if ((Get-Service fmz-postgres17 -ErrorAction SilentlyContinue).Status -ne 'Running') {
    Write-Host 'De PostgreSQL-service fmz-postgres17 draait niet.' -ForegroundColor Red
    exit 1
}

$python = (& py -3.13 -c "import sys;print(sys.executable)").Trim()
if (-not $python) { Write-Host 'Python 3.13 niet gevonden (py -3.13).' -ForegroundColor Red; exit 1 }

Push-Location $dir
try {
    # Maakt de database aan als die ontbreekt, past ontbrekende migraties toe en
    # zet synthetische accounts klaar. Bestaande gegevens blijven altijd staan.
    & $python durable_local.py bootstrap
    if ($LASTEXITCODE -ne 0) { throw 'Database voorbereiden mislukt.' }

    Write-Host ''
    Write-Host "  App:    http://127.0.0.1:$port/" -ForegroundColor Green
    Write-Host '  Login:  member@example.invalid  /  fixture-only   (synthetisch testaccount)'
    Write-Host '          member2@example.invalid /  fixture-only   (tweede account, AI-proefperiode)'
    Write-Host '          member3@example.invalid /  fixture-only   (nieuw lid: intake, AI-proefperiode)'
    Write-Host '          member4@example.invalid /  fixture-only   (nieuw lid: intake, gratis)'
    Write-Host '          youri@example.invalid   /  fixture-only   (owner: Beheer, abonnementen, kortingscodes)'
    Write-Host '  Geld:   als youri: Instellingen -> onderaan "Geld" (eigen administratie, App/PT/Alles)'
    # Stripe: de sandbox (testmodus) als _lokaal\stripe-test.env bestaat, anders nagebootst.
    $stripeKey = Join-Path $PSScriptRoot '..\..\_lokaal\stripe-test.env'
    if (Test-Path $stripeKey) {
        $env:FMZ_STRIPE_KEY_FILE = (Resolve-Path $stripeKey).Path
        Write-Host '  Betalen: Stripe-sandbox (testmodus, testkaart 4242 4242 4242 4242), geen echt geld'
    } else {
        Remove-Item Env:FMZ_STRIPE_KEY_FILE -ErrorAction SilentlyContinue
        Write-Host '  Betalen: nagebootste Stripe, geen echt geld'
    }
    # Youri AI: echte Claude als _lokaal\claude.env bestaat (ANTHROPIC_API_KEY=...), anders vaste regels.
    $claudeKey = Join-Path $PSScriptRoot '..\..\_lokaal\claude.env'
    if (Test-Path $claudeKey) {
        $env:FMZ_CLAUDE_KEY_FILE = (Resolve-Path $claudeKey).Path
        if (-not $env:FMZ_AI_PROVIDER) { $env:FMZ_AI_PROVIDER = 'claude' }
        Write-Host '  Youri AI: echte Claude (kost geld per AI-actie, telt van het AI-tegoed)'
    } else {
        Remove-Item Env:FMZ_CLAUDE_KEY_FILE -ErrorAction SilentlyContinue
        Write-Host '  Youri AI: vaste regels (geen Claude-sleutel in _lokaal\claude.env)'
    }
    Write-Host '  Opslag: lokale PostgreSQL, database fmz_staging_lokaal (blijft bewaard na herstart)'
    Write-Host '  Stop:   Ctrl+C'
    Write-Host ''

    $env:FMZ_PYTHON = $python
    $env:FMZ_PG_DATABASE = 'fmz_staging_lokaal'
    # Fotocheck: sleutel voor versleutelde foto's, buiten git (wordt eenmalig gemaakt).
    $fotoDir = Join-Path $PSScriptRoot '..\..\_lokaal'
    New-Item -ItemType Directory -Force $fotoDir | Out-Null
    $fotoKey = Join-Path $fotoDir 'fotocheck-sleutel.txt'
    if (-not (Test-Path $fotoKey)) {
        $b = New-Object byte[] 32; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
        Set-Content -Path $fotoKey -Value (($b | ForEach-Object { $_.ToString('x2') }) -join '') -Encoding ascii -NoNewline
    }
    $env:FMZ_FOTO_KEY_FILE = (Resolve-Path $fotoKey).Path
    & node durable_local_front.cjs "--port=$port"
}
finally {
    Pop-Location
}
