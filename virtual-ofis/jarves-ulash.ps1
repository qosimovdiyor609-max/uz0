# Jarves (Telegram) va Virtual Ofisni bog'lash: umumiy maxfiy kalit yaratib, ikkala loyihaga qo'yadi va joylaydi.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Write-Host "`n=== Jarves <-> Virtual Ofis ===`n" -ForegroundColor Cyan
$bytes = New-Object byte[] 24
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$key = ([Convert]::ToBase64String($bytes) -replace '[+/=]', 'x')
function Put($folder, $name, $value) {
    Push-Location (Join-Path $PSScriptRoot $folder)
    cmd /c "npx --yes vercel env rm $name production --yes >nul 2>&1"
    $value | npx --yes vercel env add $name --environment=production
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw "$name saqlanmadi ($folder)" }
    Pop-Location
}
Put '.' 'OFFICE_KEY' $key
Put '..\uz0-bot' 'OFFICE_KEY' $key
Put '..\uz0-bot' 'OFFICE_URL' 'https://virtual-ofis.vercel.app'
Write-Host "`nJoylayapman (Virtual Ofis)..." -ForegroundColor Cyan
npx --yes vercel deploy --prod --yes
Write-Host "`nJoylayapman (Jarves)..." -ForegroundColor Cyan
Push-Location (Join-Path $PSScriptRoot '..\uz0-bot'); npx --yes vercel deploy --prod --yes; Pop-Location
Write-Host "`nTayyor! Jarves'ga yozing: 'bugun nechta zakaz tushdi'. Claude'ga ham yozing." -ForegroundColor Green
