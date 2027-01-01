# Lets our own server make its tunnel to the app (docs/KEY_VAULT.md). Started by "Connect Cloudflare.cmd".
# Opens Cloudflare's own page; after Authorize the server makes the tunnel, leaves it closed and deletes the sign-in.
$key = Join-Path (Join-Path $HOME '.ssh') 'hec-oracle'
$server = (Get-Content (Join-Path $PSScriptRoot 'server-address.txt') -TotalCount 1).Trim()
$name = (Get-Content (Join-Path $PSScriptRoot 'tunnel-name.txt') -TotalCount 1).Trim()
if ($name -notmatch '^[a-z0-9-]+\.hanoienglish\.com$') { Write-Host '  tunnel-name.txt is not right. Tell Claude.'; exit 1 }
Write-Host ''
Write-Host '  Connect Cloudflare'
Write-Host '  A Cloudflare page opens in your browser. Choose hanoienglish.com, then press Authorize, then come back here.'
Write-Host ''
$cmd = "sudo sh -c 'timeout 900 cloudflared tunnel login 2>&1 && /opt/hec-supabase/code/scripts/own-server/tunnel.sh make $name 2>&1'"
$opened = $false
& ssh -i $key -o BatchMode=yes -o StrictHostKeyChecking=yes $server $cmd | ForEach-Object {
  if (-not $opened -and $_ -match '(https://dash\.cloudflare\.com/argotunnel\S+)') { $opened = $true; Start-Process $Matches[1] }
  elseif ($_ -match 'tunnel made and closed|ERR|error|sign in first') { Write-Host "  $_" }
}
$code = $LASTEXITCODE
Write-Host ''
if ($code -eq 0) { Write-Host '  Done. Tell Claude: Cloudflare connected.' } else { Write-Host '  That did not work. Tell Claude what it says above.' }
exit $code
