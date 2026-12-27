# أجزا (نسخة التسطيب): يقوّم كل حاجة لو مش شغالة (الأيقونة بتنادي عليه لو البرنامج مش بيرد)
. (Join-Path $PSScriptRoot '..\install\books.ps1')
. (Join-Path $PSScriptRoot 'newbook.ps1')
$task = $(if ($Product -and $Product.task) { [string]$Product.task } else { 'Agza' })
Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue | Where-Object { $_.State -eq 'Disabled' -and "$($_.Actions.Arguments)".IndexOf($Agza, [StringComparison]::OrdinalIgnoreCase) -ge 0 } | Enable-ScheduledTask -ErrorAction SilentlyContinue | Out-Null   # تسطيب اتلغى في النص
if (-not (Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue)) { Register-AgzaTask }      # البرنامج اتشال واتسطب تاني، أو الويندوز اتعاد
Start-Postgres; Start-Api; Start-Web; Start-Drawer; Start-Helper
exit 0
