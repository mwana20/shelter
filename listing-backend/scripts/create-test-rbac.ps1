param(
    [Parameter(Mandatory = $false)]
    [string]$DatabaseUrl
)

$backendDir = Split-Path -Parent $PSScriptRoot
Set-Location $backendDir

if (-not $DatabaseUrl) {
    $secureUrl = Read-Host "Enter PostgreSQL DATABASE_URL"
    $DatabaseUrl = $secureUrl
}

if (-not $DatabaseUrl.StartsWith("postgresql://")) {
    throw "DATABASE_URL must be a postgresql:// connection string."
}

$env:DATABASE_URL = $DatabaseUrl
$env:DIRECT_URL = $DatabaseUrl

node prisma/create-test-accounts.js
