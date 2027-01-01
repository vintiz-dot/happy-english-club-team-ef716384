# Gives our own server its read-only Bitwarden access token (docs/KEY_VAULT.md). Started by "Give the server its key.cmd".
# The token is typed here, hidden, goes straight to the server over SSH, and is not kept on this laptop.
$ErrorActionPreference = 'Stop'
$key = Join-Path (Join-Path $HOME '.ssh') 'hec-oracle'
$cmd = 'sudo /usr/bin/python3 /opt/hec-supabase/code/scripts/own-server/vault_sync.py --token'
Write-Host ''
Write-Host '  Give the server its key'
Write-Host ''
$typed = Read-Host '  Paste the hec-server access token here (it stays hidden) and press Enter' -AsSecureString
$plain = (New-Object Net.NetworkCredential('', $typed)).Password.Trim()
if (-not $plain) { Write-Host '  Nothing was pasted.'; exit 1 }
Write-Host ''
$server = (Get-Content (Join-Path $PSScriptRoot 'server-address.txt') -TotalCount 1).Trim()
$plain | & ssh -i $key -o BatchMode=yes -o StrictHostKeyChecking=yes $server $cmd
$code = $LASTEXITCODE
$plain = $null
Write-Host ''
if ($code -eq 0) { Write-Host '  Done. Tell Claude: server key given.' } else { Write-Host '  That did not work. Tell Claude what it says above.' }
exit $code
