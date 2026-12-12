# uz0 bot: Vercel'ga joylash (bepul, 24/7).
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Write-Host "`n=== uz0 bot - Vercel'ga joylash ===`n" -ForegroundColor Cyan

npx --yes vercel link --yes --project uz0-bot
if ($LASTEXITCODE -ne 0) { throw "Vercel loyihasiga ulanib bo'lmadi" }

function Set-Secret($name, $prompt) {
    $value = Read-Host $prompt
    if ([string]::IsNullOrWhiteSpace($value)) { Write-Host "  $name o'zgartirilmadi." ; return }
    npx --yes vercel env rm $name production --yes 2>$null | Out-Null
    $value.Trim() | npx --yes vercel env add $name production
    if ($LASTEXITCODE -ne 0) { throw "$name saqlanmadi" }
}

Write-Host "`nKalitlarni shu yerga qo'ying (bo'sh qoldirsangiz, eskisi qoladi):" -ForegroundColor Yellow
Set-Secret 'TELEGRAM_BOT_TOKEN' 'Telegram bot tokeni (BotFather bergan)'
Set-Secret 'GROQ_API_KEY' 'Groq API kaliti (console.groq.com/keys)'

npx --yes vercel deploy --prod --yes
if ($LASTEXITCODE -ne 0) { throw "Joylash muvaffaqiyatsiz" }
Write-Host "`nTayyor! Endi Claude'ga 'tayyor' deb yozing." -ForegroundColor Green
