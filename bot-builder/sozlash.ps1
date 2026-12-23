# Bot yaratuvchi: Vercel'ga joylash (bepul). Token faqat shu oynada kiritiladi.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Write-Host "`n=== Bot yaratuvchi - sozlash ===`n" -ForegroundColor Cyan

npx --yes vercel link --yes --project bot-yaratuvchi
if ($LASTEXITCODE -ne 0) { throw "Vercel loyihasiga ulanib bo'lmadi" }

$envList = (cmd /c "npx --yes vercel env ls production 2>&1") -join "`n"

function Set-Value($name, $value) {
    cmd /c "npx --yes vercel env rm $name production --yes >nul 2>&1"
    $value.Trim() | npx --yes vercel env add $name production
    if ($LASTEXITCODE -ne 0) { throw "$name saqlanmadi" }
}

Write-Host "`n(Bo'sh qoldirsangiz, eskisi o'zgarmaydi)" -ForegroundColor Yellow
$token = Read-Host "1) Asosiy bot tokeni (@BotFather bergan)"
if (-not [string]::IsNullOrWhiteSpace($token)) {
    if ($token.Trim() -notmatch '^\d{6,12}:[A-Za-z0-9_-]{30,}$') { throw "Bu bot tokeniga o'xshamaydi" }
    Set-Value 'MAIN_BOT_TOKEN' $token
}
$admin = Read-Host "2) Sizning Telegram ID raqamingiz (admin)"
if (-not [string]::IsNullOrWhiteSpace($admin)) {
    if ($admin.Trim() -notmatch '^\d{5,15}$') { throw "ID faqat raqamlardan iborat bo'ladi" }
    Set-Value 'ADMIN_ID' $admin
}

# Shifrlash kaliti: faqat bir marta yaratiladi (o'zgarsa, saqlangan tokenlar ochilmay qoladi).
if ($envList -notmatch 'ENC_KEY') {
    $bytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    Set-Value 'ENC_KEY' ([Convert]::ToBase64String($bytes))
    Write-Host "Shifrlash kaliti yaratildi." -ForegroundColor Green
}

if ($envList -notmatch 'KV_REST_API_URL|UPSTASH_REDIS_REST_URL') {
    Write-Host "`nDIQQAT: ma'lumotlar bazasi hali ulanmagan!" -ForegroundColor Red
    Write-Host "Vercel -> bot-yaratuvchi -> Storage -> Upstash (Redis) -> Create, keyin shu faylni qayta ishga tushiring." -ForegroundColor Yellow
    Start-Process "https://vercel.com/dashboard"
    exit 1
}

$out = npx --yes vercel deploy --prod --yes
if ($LASTEXITCODE -ne 0) { throw "Joylash muvaffaqiyatsiz" }
Write-Host "`nBotni ulayapman..." -ForegroundColor Cyan
$url = ($out | Where-Object { $_ -match '^https://' } | Select-Object -Last 1).Trim()
# Doimiy (production) manzilni topamiz: eng qisqa *.vercel.app alias.
$inspect = (cmd /c "npx --yes vercel inspect $url 2>&1") -join "`n"
$prod = [regex]::Matches($inspect, 'https://[a-z0-9-]+\.vercel\.app') | ForEach-Object { $_.Value } | Sort-Object Length | Select-Object -First 1
if (-not $prod) { $prod = 'https://bot-yaratuvchi.vercel.app' }
Write-Host "Manzil: $prod"
$setup = Invoke-RestMethod "$prod/api/setup"
$setup | ConvertTo-Json | Write-Host
if ($setup.ok) { Write-Host "`nTayyor! $($setup.bot) ga kirib /start yozing. Claude'ga 'tayyor' deb yozing." -ForegroundColor Green }
else { Write-Host "`nXato: $($setup.error). Natijani Claude'ga yuboring." -ForegroundColor Red }
