// البرنامج الصغير على الجهاز (drawer.ps1) بيقبل الطلب من صفحة أجزا بس (على بورتها). قبل كده أي صفحة على أي بورت محلي كانت بتوصله،
// فاختبار على جهاز عليه أجزا كان بيشف شباك البرنامج الحقيقي.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'..','agza',...f.split('/')),'utf8');
const drawer=read('install/drawer.ps1'),books=read('install/books.ps1');
assert.match(drawer,/\[int\]\$WebPort = 8090/);
assert.ok(drawer.includes("$okOrigin = (-not $origin) -or ($origin -match ('^http://(127\\.0\\.0\\.1|localhost):' + $WebPort + '$'))"),'البورت لازم يبقى بورت أجزا');
assert.ok(books.includes('\'-WebPort\', "$WebPort"'),'books.ps1 بيقول للبرنامج الصغير بورت أجزا');
console.log('agza-drawer-origin: OK');
