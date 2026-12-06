<#
  أجزا (2026-12-06): نسخ كل جداول فارما فلاي زي ما هي من النسخة اللي على اللاب (SQL Server، للقراية بس) لـ schema اسمها
  pf_raw في قاعدة الدفتر (PostgreSQL)، وبعدين التأكد إن عدد الصفوف هو هو في كل جدول.
  بدل import\copy.py القديم: SQL Server اللي على اللاب بيدخل بحساب الويندوز بس (مفيش يوزر SQL ولا TCP)، وده بيقراه بـ
  SqlClient بحساب الويندوز من غير ما يغيّر أي إعداد. مابيكتبش في SQL Server خالص (القراية بس، ApplicationIntent=ReadOnly).
  الاستخدام (كلمة سر postgres في $env:PGPASSWORD):
    copy-pharmafly.ps1 -PgBin D:\AskerTrial\bin\pg\pgsql\bin -PgPort 5433 -PgDb asker_next
#>
param(
  [string]$SqlServer = '(local)\ASKER_ANALYSIS',
  [string]$SqlDb = 'PharmaYaqez_Live',
  [Parameter(Mandatory = $true)][string]$PgBin,
  [int]$PgPort = 5433,
  [Parameter(Mandatory = $true)][string]$PgDb,
  [string[]]$Only = @()
)
$ErrorActionPreference = 'Stop'

# نفس أنواع copy.py: اللي مش هنا بيتنقل نص
$PgType = @{
  'bigint' = 'bigint'; 'int' = 'bigint'; 'smallint' = 'integer'; 'tinyint' = 'smallint'; 'bit' = 'boolean'
  'decimal' = 'numeric'; 'numeric' = 'numeric'; 'money' = 'numeric'; 'smallmoney' = 'numeric'
  'float' = 'double precision'; 'real' = 'double precision'
  'date' = 'date'; 'datetime' = 'timestamp'; 'datetime2' = 'timestamp'; 'smalldatetime' = 'timestamp'
  'datetimeoffset' = 'timestamptz'; 'time' = 'time'; 'uniqueidentifier' = 'uuid'
  'binary' = 'bytea'; 'varbinary' = 'bytea'; 'image' = 'bytea'; 'timestamp' = 'bytea'; 'rowversion' = 'bytea'
}
$TextTypes = @('char', 'varchar', 'nchar', 'nvarchar', 'text', 'ntext', 'sysname')

if (-not ('AgzaPfCopy' -as [type])) {
  Add-Type -ReferencedAssemblies System.Data -TypeDefinition @'
using System;
using System.Data;
using System.Data.SqlClient;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Text;

public static class AgzaPfCopy {
  static readonly CultureInfo Inv = CultureInfo.InvariantCulture;

  // one CSV field (PostgreSQL COPY ... csv): NULL = nothing; text always quoted so "" stays an empty string
  static void Field(StringBuilder sb, object v) {
    if (v == null || v is DBNull) return;
    if (v is string) { Quote(sb, (string)v); return; }
    if (v is bool) { sb.Append((bool)v ? 't' : 'f'); return; }
    if (v is DateTime) { sb.Append(((DateTime)v).ToString("yyyy-MM-dd HH:mm:ss.fffffff", Inv)); return; }
    if (v is DateTimeOffset) { sb.Append(((DateTimeOffset)v).ToString("yyyy-MM-dd HH:mm:ss.fffffffzzz", Inv)); return; }
    if (v is TimeSpan) { sb.Append(((TimeSpan)v).ToString("c", Inv)); return; }
    if (v is byte[]) { byte[] b = (byte[])v; sb.Append("\\x"); foreach (byte x in b) sb.Append(x.ToString("x2")); return; }
    if (v is double) { sb.Append(((double)v).ToString("R", Inv)); return; }
    if (v is float) { sb.Append(((float)v).ToString("R", Inv)); return; }
    if (v is Guid) { sb.Append(((Guid)v).ToString()); return; }
    IFormattable f = v as IFormattable;
    if (f != null) { sb.Append(f.ToString(null, Inv)); return; }
    Quote(sb, v.ToString());
  }
  static void Quote(StringBuilder sb, string s) {
    sb.Append('"');
    foreach (char c in s) { if (c == '\0') continue; if (c == '"') sb.Append('"'); sb.Append(c); }
    sb.Append('"');
  }

  // reads one SELECT and streams it into «psql -c "copy <target> from stdin with (format csv)"»; returns the rows sent
  public static long Copy(string sqlConn, string select, string psql, string psqlArgs, string target) {
    var psi = new ProcessStartInfo(psql, psqlArgs + " -c \"copy " + target.Replace("\"", "\\\"") + " from stdin with (format csv, header true)\"");
    psi.UseShellExecute = false; psi.RedirectStandardInput = true; psi.RedirectStandardError = true; psi.RedirectStandardOutput = true;
    psi.CreateNoWindow = true; psi.StandardErrorEncoding = Encoding.UTF8;
    long n = 0;
    using (var p = Process.Start(psi)) {
      var err = p.StandardError.ReadToEndAsync();
      var outp = p.StandardOutput.ReadToEndAsync();
      // psql stopped in the middle (bad row, disk full): the write fails with «pipe is broken» and psql's own reason is in stderr
      try {
      using (var w = new StreamWriter(p.StandardInput.BaseStream, new UTF8Encoding(false), 1 << 16)) {
        w.NewLine = "\n";
        // first line = a header COPY skips: .NET may put a BOM in front of the stream (the console's input encoding), and it lands there
        w.WriteLine("h");
        using (var cn = new SqlConnection(sqlConn)) {
          cn.Open();
          using (var cmd = new SqlCommand(select, cn)) {
            cmd.CommandTimeout = 0;
            using (var rd = cmd.ExecuteReader(CommandBehavior.SequentialAccess)) {
              int k = rd.FieldCount; var sb = new StringBuilder(4096); var vals = new object[k];
              while (rd.Read()) {
                sb.Clear();
                for (int i = 0; i < k; i++) { if (i > 0) sb.Append(','); Field(sb, rd.GetValue(i)); }
                w.WriteLine(sb.ToString());
                n++;
              }
            }
          }
        }
      }
      } catch (IOException) {
        p.WaitForExit();
        throw new Exception("psql copy " + target + " stopped: " + err.Result.Trim());
      }
      p.WaitForExit();
      if (p.ExitCode != 0) throw new Exception("psql copy " + target + " failed: " + err.Result.Trim());
    }
    return n;
  }
}
'@
}

$sqlConn = "Server=$SqlServer;Database=$SqlDb;Integrated Security=SSPI;ApplicationIntent=ReadOnly;Connect Timeout=30"
$psql = Join-Path $PgBin 'psql.exe'
$psqlArgs = "-h 127.0.0.1 -p $PgPort -U postgres -d $PgDb -v ON_ERROR_STOP=1 -q -X"
# SQL بيروح في ملف مش في سطر الأوامر: PowerShell 5.1 بيشيل علامات " من الأوامر اللي بتتبعت لبرنامج تاني
$sqlTmp = Join-Path $env:TEMP ("agza-copy-" + $PID + ".sql")
function Pg([string]$sql) {
  [IO.File]::WriteAllText($sqlTmp, $sql, (New-Object Text.UTF8Encoding($false)))
  $out = & $psql -h 127.0.0.1 -p $PgPort -U postgres -d $PgDb -v ON_ERROR_STOP=1 -q -X -tA -f $sqlTmp
  if ($LASTEXITCODE -ne 0) { throw "psql: $sql" }
  return $out
}
function Qi([string]$n) { '"' + $n.Replace('"', '""') + '"' }

$cn = New-Object System.Data.SqlClient.SqlConnection $sqlConn
$cn.Open()
try {
  $cmd = $cn.CreateCommand()
  $cmd.CommandText = 'select s.name as sch, t.name as tbl from sys.tables t join sys.schemas s on s.schema_id = t.schema_id order by s.name, t.name'
  $tables = @(); $rd = $cmd.ExecuteReader(); while ($rd.Read()) { $tables += [pscustomobject]@{ sch = $rd.GetString(0); tbl = $rd.GetString(1) } }; $rd.Close()
  $Only = @($Only | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })   # «-File» بيبعت «A,B» كلمة واحدة
  if ($Only.Count) { $tables = @($tables | Where-Object { $Only -contains $_.tbl }) }

  Pg 'set client_min_messages = warning; create schema if not exists pf_raw; revoke all on schema pf_raw from public' | Out-Null
  $bad = 0; $total = 0L
  foreach ($t in $tables) {
    $full = "[$($t.sch)].[$($t.tbl)]"
    $target = 'pf_raw.' + (Qi $(if ($t.sch -eq 'dbo') { $t.tbl } else { "$($t.sch).$($t.tbl)" }))
    $cmd.CommandText = 'select c.name, ty.name from sys.columns c join sys.types ty on ty.user_type_id = c.user_type_id where c.object_id = object_id(@t) order by c.column_id'
    $cmd.Parameters.Clear(); [void]$cmd.Parameters.AddWithValue('@t', $full)
    $cols = @(); $rd = $cmd.ExecuteReader(); while ($rd.Read()) { $cols += [pscustomobject]@{ col = $rd.GetString(0); type = $rd.GetString(1) } }; $rd.Close()
    $def = ($cols | ForEach-Object { (Qi $_.col) + ' ' + $(if ($PgType.ContainsKey($_.type)) { $PgType[$_.type] } else { 'text' }) }) -join ', '
    Pg "set client_min_messages = warning; drop table if exists $target; create table $target ($def)" | Out-Null
    $select = ($cols | ForEach-Object {
      if ($PgType.ContainsKey($_.type) -or $TextTypes -contains $_.type) { "[$($_.col)]" } else { "cast([$($_.col)] as nvarchar(max)) as [$($_.col)]" }
    }) -join ', '
    $sent = [AgzaPfCopy]::Copy($sqlConn, "select $select from $full", $psql, $psqlArgs, $target)
    $cmd.CommandText = "select count_big(*) from $full"; $cmd.Parameters.Clear()
    $srcN = [long]$cmd.ExecuteScalar()
    $dstN = [long](Pg "select count(*) from $target")
    $total += $dstN
    if ($srcN -ne $dstN) { $bad++; Write-Output ("FAIL {0}: {1:N0} <- {2:N0}" -f $t.tbl, $srcN, $dstN) }
    else { Write-Output ("OK   {0}: {1:N0}" -f $t.tbl, $dstN) }
  }
} finally { $cn.Close(); Remove-Item $sqlTmp -ErrorAction SilentlyContinue }
$end = ("copied {0} tables, {1:N0} rows" -f $tables.Count, $total) + $(if ($bad) { ", $bad with a different count" } else { ', all counts match' })
Write-Output $end
if ($bad) { exit 1 }
exit 0
