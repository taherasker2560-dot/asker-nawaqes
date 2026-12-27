# ملفات Access وExcel القديمة (محرك Jet 32 بت اللي مع الويندوز): samples.ps1 بينادي عليه
param([Parameter(Mandatory = $true)][string]$Out)
$ErrorActionPreference='Stop'; $O = $Out.TrimEnd('\') + '\'; $D=[IO.File]::ReadAllText($O+'data.json',[Text.Encoding]::UTF8) | ConvertFrom-Json; $inv=[Globalization.CultureInfo]::InvariantCulture
Remove-Item ($O+'old.mdb'),($O+'old.xls'),($O+'pw.mdb') -ErrorAction SilentlyContinue
$cat=New-Object -ComObject ADOX.Catalog; [void]$cat.Create("Provider=Microsoft.Jet.OLEDB.4.0;Data Source=$($O)old.mdb"); $cat.ActiveConnection.Close()
[void]$cat.Create("Provider=Microsoft.Jet.OLEDB.4.0;Data Source=$($O)pw.mdb;Jet OLEDB:Database Password=abc"); $cat.ActiveConnection.Close()
$cn=New-Object Data.OleDb.OleDbConnection "Provider=Microsoft.Jet.OLEDB.4.0;Data Source=$($O)old.mdb"; $cn.Open(); $c=$cn.CreateCommand()
foreach($q in 'create table Medicines (MedID long, MedName text(120), SellPrice currency, BuyPrice currency, Qty double, ExpDate datetime)','create table Customers (CustID long, CustName text(80), Tel text(20), Balance currency)'){ $c.CommandText=$q; [void]$c.ExecuteNonQuery() }
$st=@{}; foreach($s in $D.stock){ if($s.qty -gt 0){ $st[[int]$s.item]=[double]$st[[int]$s.item]+$s.qty } }
$t=$cn.BeginTransaction(); $c.Transaction=$t; foreach($i in $D.items){ $c.CommandText="insert into Medicines values ($($i.id),'$($i.name)',$($i.price.ToString($inv)),$($i.cost.ToString($inv)),$([double]$st[[int]$i.id]),#2028-05-01#)"; [void]$c.ExecuteNonQuery() }
foreach($x in $D.cust){ $c.CommandText="insert into Customers values ($($x.id),'$($x.name)','$($x.phone)',$($x.bal.ToString($inv)))"; [void]$c.ExecuteNonQuery() }; $t.Commit(); $cn.Close()
$cn=New-Object Data.OleDb.OleDbConnection "Provider=Microsoft.Jet.OLEDB.4.0;Data Source=$($O)old.xls;Extended Properties=`"Excel 8.0;HDR=YES`""; $cn.Open(); $c=$cn.CreateCommand(); $c.CommandText='create table [Items] ([Item Name] varchar(200), [Price] double, [Quantity] double)'; [void]$c.ExecuteNonQuery()
foreach($i in ($D.items | Select-Object -First 80)){ $c.CommandText="insert into [Items] values ('$($i.name)',$($i.price.ToString($inv)),$([double]$st[[int]$i.id]))"; [void]$c.ExecuteNonQuery() }; $cn.Close(); 'mdb xls ok'
