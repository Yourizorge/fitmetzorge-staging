# Start de app in online stand op deze laptop (nagebootste Supabase, lokale database, nep-accounts).
# Open daarna http://127.0.0.1:18795 . Stoppen: Ctrl+C.
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '_offline\phase6e_server_v1')
& py -3.13 proef_online.py
