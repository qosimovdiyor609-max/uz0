# Ma'lumotlar bazasini (Upstash) virtual-ofis loyihasiga to'g'ri ulash.
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot
Write-Host "`n=== Bazani ulash ===`n" -ForegroundColor Cyan
foreach ($k in 'KV_REST_API_URL', 'KV_REST_API_TOKEN') { cmd /c "npx --yes vercel env rm $k production --yes >nul 2>&1" }
Write-Host "Eski noto'g'ri sozlama o'chirildi." -ForegroundColor Green
Write-Host "`nHozir brauzerda Vercel ochiladi:" -ForegroundColor Yellow
Write-Host "  1) 'Connect Database' (yoki 'Connect Store') ni bosing"
Write-Host "  2) Ro'yxatdan 'upstash-kv-fuchsia-pocket' ni tanlang"
Write-Host "  3) 'Connect' ni bosing (Environments: hammasi belgilangan bo'lsin)"
Start-Process "https://vercel.com/diyorbek10/virtual-ofis/stores"
Read-Host "`nUlab bo'lgach, shu yerga qaytib Enter bosing"
$envList = (cmd /c "npx --yes vercel env ls production 2>&1") -join "`n"
if ($envList -notmatch 'KV_REST_API_URL') { Write-Host "Baza hali ulanmagan ko'rinadi. Brauzerda ulang va baza.cmd ni qayta ishga tushiring." -ForegroundColor Red; exit 1 }
npx --yes vercel deploy --prod --yes
Write-Host "`nTayyor! Panelni yangilang (F5). Claude'ga yozing." -ForegroundColor Green
