# Copies the keys kept in files on this laptop into Bitwarden (docs/KEY_VAULT.md). Started by "Move my keys.cmd".
# The access token is typed here, hidden, and kept only while this window is open.
$ErrorActionPreference = 'Stop'
$version = '2.1.0'
$sha = '8d6f2b51beb6f992b5b1de8b85a98bdf18de74096b724d17fa06219fc23f2bd5'
$url = "https://github.com/bitwarden/sdk-sm/releases/download/bws-v$version/bws-x86_64-pc-windows-msvc-$version.zip"
$dir = Join-Path $HOME 'hec-tools'
$dir = Join-Path $dir "bws-$version"
$bin = Join-Path $dir 'bws.exe'
$node = Get-Command node -ErrorAction SilentlyContinue

Write-Host ''
Write-Host '  Copy the keys on this laptop into Bitwarden'
Write-Host ''
if (-not $node) { Write-Host '  Node is not installed here. Tell Claude.'; exit 1 }

if ($env:BWS_BIN) { $bin = $env:BWS_BIN }
elseif (-not (Test-Path $bin)) {
  Write-Host "  This downloads Bitwarden's own small program (bws $version, about 6 MB, from github.com/bitwarden)."
  Read-Host '  Press Enter to go on, or close this window to stop' | Out-Null
  New-Item -ItemType Directory -Force $dir | Out-Null
  $zip = Join-Path $dir 'bws.zip'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $ProgressPreference = 'SilentlyContinue'
  Invoke-WebRequest -UseBasicParsing $url -OutFile $zip
  if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $sha) {
    Remove-Item $zip
    Write-Host '  The download is not the file Bitwarden published. Stopped. Tell Claude.'; exit 1
  }
  Expand-Archive -Force $zip $dir
  Remove-Item $zip
}

$typed = Read-Host '  Paste the access token here (it stays hidden) and press Enter' -AsSecureString
$env:BWS_ACCESS_TOKEN = (New-Object Net.NetworkCredential('', $typed)).Password.Trim()
$env:BWS_BIN = $bin
Write-Host ''
try { & $node.Source (Join-Path $PSScriptRoot 'move-keys.mjs') laptop; $code = $LASTEXITCODE }
finally { Remove-Item Env:BWS_ACCESS_TOKEN -ErrorAction SilentlyContinue }
exit $code
