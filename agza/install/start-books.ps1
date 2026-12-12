# أجزا (2026-12-06): يقوّم الدفتر (PostgreSQL) والـ API (PostgREST) والبوابة (Caddy على 8090) وبرنامج درج النقدية (8092) لو مش شغالين.
. (Join-Path $PSScriptRoot 'books.ps1')
Start-Postgres
Start-Api
Start-Web
Start-Drawer
if ((Test-Port $ApiPort) -and (Test-Port $WebPort)) { Log "أجزا شغال: http://127.0.0.1:$WebPort/"; exit 0 }
Log 'أجزا ماقامش كامل: شوف D:\AskerTrial\logs'
exit 1
