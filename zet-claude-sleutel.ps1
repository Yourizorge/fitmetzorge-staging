# Zet je Claude API-sleutel veilig klaar voor de lokale app.
# De sleutel komt in ..\..\_lokaal\claude.env (buiten git) en wordt nergens getoond.
# Gebruik: rechtsklik > "Uitvoeren met PowerShell", of in een terminal: .\zet-claude-sleutel.ps1
$ErrorActionPreference = 'Stop'
$dir = Join-Path $PSScriptRoot '..\..\_lokaal'
New-Item -ItemType Directory -Force $dir | Out-Null
$file = Join-Path $dir 'claude.env'
Write-Host 'Plak je Claude API-sleutel (begint met sk-ant-). Je ziet hem niet terwijl je plakt.'
$secure = Read-Host -AsSecureString 'Sleutel'
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim() }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
if (-not $key.StartsWith('sk-ant-')) { Write-Host 'Dit lijkt geen Claude-sleutel (moet met sk-ant- beginnen). Er is niets opgeslagen.' -ForegroundColor Red; exit 1 }
Set-Content -Path $file -Value "ANTHROPIC_API_KEY=$key" -Encoding ascii -NoNewline
$key = $null
Write-Host "Opgeslagen in $((Resolve-Path $file).Path). Start de app opnieuw met .\start-lokaal.ps1" -ForegroundColor Green
