// عينات متألّفة بكل أشكال النسخ اللي أجزا بيقراها (أصناف وعملاء وموردين وهمية):  OUT=<فولدر> node samples.cjs، وبعده samples.ps1 للأشكال اللي محتاجة ويندوز
const fs=require('fs'),path=require('path'),O=path.resolve(process.env.OUT||'samples')+'/';fs.mkdirSync(O,{recursive:true});let seed=7;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;};
const A=['DEMO','SAMPLE','TESTA','FAKO','NOVA','ZENTO','LORIX','MAVRO'],B=['CIN','DOL','PRIL','ZOLE','MOX','TAN','FEN','RIN','VIT','GEL'],F=['20 TAB','10 CAP','100 ML SYRUP','30 GM CREAM','5 AMP','15 ML DROPS'];
const items=[];let id=100;for(const a of A)for(const b of B)for(const f of F.slice(0,4)){id+=1+Math.floor(rnd()*3);const price=Math.round((5+rnd()*300)*4)/4;items.push({id,name:`${a}${b} ${f}`,ar:`صنف تجربة ${id}`,price,cost:Math.round(price*0.8*100)/100,bar:rnd()>0.2?'622'+String(1000000000+id):'',pack:f.includes('TAB')?2:1});}
const stock=[];for(const i of items){const n=Math.floor(rnd()*3);for(let k=0;k<n;k++)stock.push({item:i.id,qty:1+Math.floor(rnd()*20),y:2027+Math.floor(rnd()*3),m:1+Math.floor(rnd()*12),cost:i.cost});}
stock.push({item:items[0].id,qty:-3,y:2028,m:1,cost:items[0].cost});
const cust=[];for(let k=1;k<=60;k++)cust.push({id:k,name:`عميل تجربة ${k}`,phone:'010'+String(10000000+k*137),bal:k%3?0:Math.round(rnd()*50000)/100});
const supp=[];for(let k=1;k<=12;k++)supp.push({id:k,name:`مورد تجربة ${k}`,phone:'02'+String(23000000+k),bal:k%2?Math.round(rnd()*500000)/100:0});
const sales=[];for(let k=1;k<=500;k++){const i=items[Math.floor(rnd()*items.length)];sales.push({id:k,item:i.id,qty:1+Math.floor(rnd()*3),price:i.price});}
const sum=(a,f)=>Math.round(a.reduce((x,y)=>x+f(y),0)*100)/100;
fs.writeFileSync(O+'expect.json',JSON.stringify({items:items.length,stockQty:sum(stock.filter(s=>s.qty>0),s=>s.qty),cust:cust.length,cbal:sum(cust,c=>c.bal),supp:supp.length,sbal:sum(supp,c=>c.bal),stockNet:sum([...new Set(stock.map(s=>s.item))],i=>Math.max(0,sum(stock.filter(s=>s.item===i),s=>s.qty))),withStock:new Set(stock.filter(s=>s.qty>0).map(s=>s.item)).size}));
const q=s=>"'"+String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'")+"'",d=s=>`${s.y}-${String(s.m).padStart(2,'0')}-01`;
// MySQL dump
let m='-- MySQL dump 10.13\n/*!40101 SET NAMES utf8 */;\nCREATE TABLE `tbl_items` (\n  `item_id` int(11) NOT NULL AUTO_INCREMENT,\n  `item_name` varchar(200) DEFAULT NULL,\n  `item_name_ar` varchar(200) DEFAULT NULL,\n  `barcode` varchar(30),\n  `sell_price` decimal(10,2) DEFAULT \'0.00\',\n  `buy_price` decimal(10,2),\n  PRIMARY KEY (`item_id`),\n  KEY `n` (`item_name`)\n) ENGINE=InnoDB;\n';
m+='CREATE TABLE `stock_batches` (`id` int NOT NULL, `item_id` int, `qty` decimal(10,2), `exp_date` date, PRIMARY KEY (`id`));\nCREATE TABLE `customers` (`id` int, `customer_name` varchar(100), `mobile` varchar(20), `balance` decimal(12,2));\nCREATE TABLE `suppliers` (`id` int, `supplier_name` varchar(100), `phone` varchar(20), `balance` decimal(12,2));\nCREATE TABLE `sales_details` (`id` int, `item_id` int, `qty` int, `price` decimal(10,2));\n';
for(let i=0;i<items.length;i+=50)m+='INSERT INTO `tbl_items` VALUES '+items.slice(i,i+50).map(x=>`(${x.id},${q(x.name+(x.id%50===0?"; it's":''))},${q(x.ar)},${x.bar?q(x.bar):'NULL'},${x.price.toFixed(2)},${x.cost.toFixed(2)})`).join(',')+';\n';
m+='INSERT INTO `stock_batches` (`id`,`item_id`,`qty`,`exp_date`) VALUES '+stock.map((s,k)=>`(${k+1},${s.item},${s.qty}.00,'${d(s)}')`).join(',')+';\n';
m+='INSERT INTO `customers` VALUES '+cust.map(c=>`(${c.id},${q(c.name)},${q(c.phone)},${c.bal})`).join(',')+';\nINSERT INTO `suppliers` VALUES '+supp.map(c=>`(${c.id},${q(c.name)},${q(c.phone)},${c.bal})`).join(',')+';\nINSERT INTO `sales_details` VALUES '+sales.map(s=>`(${s.id},${s.item},${s.qty},${s.price})`).join(',')+';\n';
fs.writeFileSync(O+'mysql.sql',m);
// SQL Server script
let g='USE [Pharm]\r\nGO\r\nCREATE TABLE [dbo].[Drugs](\r\n\t[DrugID] [int] IDENTITY(1,1) NOT NULL,\r\n\t[DrugName] [nvarchar](200) NULL,\r\n\t[PublicPrice] [money] NULL,\r\n\t[PurchasePrice] [money] NULL,\r\n\t[CurrentStock] [decimal](18, 2) NULL,\r\n\t[ExpiryDate] [datetime] NULL,\r\n CONSTRAINT [PK] PRIMARY KEY CLUSTERED ([DrugID] ASC) WITH (PAD_INDEX = OFF)\r\n)\r\nGO\r\nSET IDENTITY_INSERT [dbo].[Drugs] ON\r\n';
for(const i of items){const s=stock.filter(z=>z.item===i.id&&z.qty>0),t=s.reduce((a,b)=>a+b.qty,0);g+=`INSERT [dbo].[Drugs] ([DrugID], [DrugName], [PublicPrice], [PurchasePrice], [CurrentStock], [ExpiryDate]) VALUES (${i.id}, N'${i.name}', ${i.price.toFixed(4)}, ${i.cost.toFixed(4)}, CAST(${t}.00 AS Decimal(18, 2)), ${s[0]?`CAST(N'${d(s[0])}T00:00:00.000' AS DateTime)`:'NULL'})\r\n`;}
g+='GO\r\nCREATE TABLE [dbo].[Clients]([ClientID] [int] NOT NULL,[ClientName] [nvarchar](100) NULL,[Phone] [nvarchar](20) NULL,[Balance] [money] NULL)\r\nGO\r\n'+cust.map(c=>`INSERT [dbo].[Clients] ([ClientID], [ClientName], [Phone], [Balance]) VALUES (${c.id}, N'${c.name}', N'${c.phone}', ${c.bal.toFixed(4)})`).join('\r\n')+'\r\nGO\r\n';
fs.writeFileSync(O+'mssql_script.sql',Buffer.concat([Buffer.from([0xff,0xfe]),Buffer.from(g,'utf16le')]));
// Arabic CSV, windows-1256-like (utf8 with BOM), one row per batch, price with comma, mm/yyyy
let c='\ufeffتقرير الأصناف;;;;;\r\nكود الصنف;اسم الصنف;سعر الجمهور;سعر التكلفة;الرصيد;الصلاحية\r\n';for(const i of items){const s=stock.filter(z=>z.item===i.id&&z.qty>0);if(!s.length)c+=`${i.id};${i.name};${String(i.price).replace('.',',')};${String(i.cost).replace('.',',')};0;\r\n`;for(const z of s)c+=`${i.id};${i.name};${String(i.price).replace('.',',')};${String(i.cost).replace('.',',')};${z.qty};${String(z.m).padStart(2,'0')}/${z.y}\r\n`;}
fs.writeFileSync(O+'items_ar.csv',c);
// rar (RAR5 من غير ضغط: مفيش برنامج مجاني بيعمل rar مضغوط)، باسم عربي جواه
{const z=require('node:zlib'),vi=n=>{const o=[];do{o.push(n&127|(n>127?128:0));n=Math.floor(n/128);}while(n);return Buffer.from(o);},u4=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n>>>0);return b;},hd=(...p)=>{const b=Buffer.concat(p),w=Buffer.concat([vi(b.length),b]);return Buffer.concat([u4(z.crc32(w)),w]);};
const d=fs.readFileSync(O+'items_ar.csv'),n=Buffer.from('نسخة/الأصناف.csv');fs.writeFileSync(O+'items.rar',Buffer.concat([Buffer.from('526172211a070100','hex'),hd(vi(1),vi(0),vi(0)),hd(vi(2),vi(2),vi(d.length),vi(6),vi(d.length),vi(32),u4(1780000000),u4(z.crc32(d)),vi(0),vi(0),vi(n.length),n),d,hd(vi(5),vi(0),vi(0))]));}
fs.writeFileSync(O+'data.json',JSON.stringify({items,stock,cust,supp}));
console.log(items.length,stock.length);
const D={items,stock,cust,supp};
// dbf (FoxPro/dBase, windows-1256)
const e1256=s=>{const m='\u0621\u0622\u0623\u0624\u0625\u0626\u0627\u0628\u0629\u062a\u062b\u062c\u062d\u062e\u062f\u0630\u0631\u0632\u0633\u0634\u0635\u0636';const map={};for(let i=0;i<m.length;i++)map[m[i]]=0xC1+i;const r={'ط':0xD8,'ظ':0xD9,'ع':0xDA,'غ':0xDB,'ف':0xDD,'ق':0xDE,'ك':0xDF,'ل':0xE1,'م':0xE3,'ن':0xE4,'ه':0xE5,'و':0xE6,'ى':0xEC,'ي':0xED};return Buffer.from([...s].map(c=>map[c]||r[c]||(c.charCodeAt(0)<128?c.charCodeAt(0):63)));};
function dbf(f,fields,rows){const rl=1+fields.reduce((a,x)=>a+x[2],0),hl=32+32*fields.length+1;const h=Buffer.alloc(hl);h[0]=3;h[1]=126;h[2]=12;h[3]=26;h.writeUInt32LE(rows.length,4);h.writeUInt16LE(hl,8);h.writeUInt16LE(rl,10);fields.forEach((x,i)=>{const o=32+32*i;h.write(x[0],o,'ascii');h.write(x[1],o+11,'ascii');h[o+16]=x[2];h[o+17]=x[3]||0;});h[hl-1]=0x0d;
const out=[h];for(const r of rows){const b=Buffer.alloc(rl,32);let p=1;r.forEach((v,i)=>{const w=fields[i][2];const t=fields[i][1]==='N'?Buffer.from(String(v).padStart(w)):e1256(String(v));t.copy(b,p,0,Math.min(w,t.length));p+=w;});out.push(b);}out.push(Buffer.from([0x1a]));fs.writeFileSync(f,Buffer.concat(out));}
fs.mkdirSync(O+'dbf',{recursive:true});
dbf(O+'dbf/ITEMS.DBF',[['ITEM_CODE','N',8],['ITEM_NAME','C',60],['SALE_PRICE','N',10,2],['COST','N',10,2],['BALANCE','N',10,2]],D.items.map(i=>[i.id,i.name,i.price.toFixed(2),i.cost.toFixed(2),D.stock.filter(s=>s.item===i.id&&s.qty>0).reduce((a,b)=>a+b.qty,0).toFixed(2)]));
dbf(O+'dbf/CUSTOMER.DBF',[['CODE','N',6],['NAME','C',40],['TEL','C',15],['BALANCE','N',12,2]],D.cust.map(c=>[c.id,c.name,c.phone,c.bal.toFixed(2)]));
// نفس الجدول مرتين (سنة قديمة وسنة جديدة) في فولدرين: مايتجمعوش على بعض
for(const [y,t,items] of [['2023',Date.UTC(2023,11,31),D.items.slice(0,240)],['2024',Date.UTC(2024,11,31),D.items]]){fs.mkdirSync(O+'years/'+y,{recursive:true});const f=O+`years/${y}/ITEMS.DBF`;
  dbf(f,[['ITEM_CODE','N',8],['ITEM_NAME','C',60],['SALE_PRICE','N',10,2],['COST','N',10,2],['BALANCE','N',10,2]],items.map(i=>[i.id,i.name,i.price.toFixed(2),i.cost.toFixed(2),(y==='2023'?1:D.stock.filter(s=>s.item===i.id&&s.qty>0).reduce((a,b)=>a+b.qty,0)).toFixed(2)]));fs.utimesSync(f,t/1000,t/1000);}
// كشف مش نضيف: رصيد بالسالب، ورصيد مش مفهوم، وسطر من غير اسم، وسطر الإجمالي
{let c='\ufeffكود الصنف;اسم الصنف;سعر الجمهور;سعر التكلفة;الرصيد;الصلاحية\r\n';for(let i=1;i<=30;i++)c+=`${i};DEMOMESS ${i} 20 TAB;${10+i};${8+i};${i===2?'abc':i===3?-4:5};01/2028\r\n`;c+='1;DEMOMESS 1 20 TAB;11;9;-2;01/2028\r\n;;;;7;\r\nالإجمالي;;;;141;\r\n;إجمالي المخزون;500;;141;\r\n;;;;141;\r\n';fs.writeFileSync(O+'messy.csv',c);}
// sqlite
{
const {DatabaseSync}=require('node:sqlite');try{fs.unlinkSync(O+'pharm.db');}catch{}const db=new DatabaseSync(O+'pharm.db');
db.exec('create table products(id integer primary key,name text,price real,cost_price real,image blob);create table inventory(id integer primary key,product_id integer,quantity real,expiry_date text);create table product_barcodes(product_id integer,barcode text);create table clients(id integer primary key,name text,phone text,balance real);create table vendors(id integer primary key,name text,phone text,balance real);create table invoice_items(id integer,product_id integer,quantity real,price real);begin');
let q=db.prepare('insert into products values(?,?,?,?,?)');for(const i of D.items)q.run(i.id+5000,i.name,i.price,i.cost,Buffer.from([1,2,3]));
q=db.prepare('insert into inventory values(?,?,?,?)');D.stock.forEach((s,k)=>q.run(k+1,s.item+5000,s.qty,`${s.y}-${String(s.m).padStart(2,'0')}-15`));q=db.prepare('insert into product_barcodes values(?,?)');for(const i of D.items)if(i.bar)q.run(i.id+5000,i.bar);
q=db.prepare('insert into clients values(?,?,?,?)');for(const c of D.cust)q.run(c.id,c.name,c.phone,c.bal);q=db.prepare('insert into vendors values(?,?,?,?)');for(const c of D.supp)q.run(c.id,c.name,c.phone,c.bal);db.exec('commit');db.close();
// رصيد على كود مالوش صنف. وفولدر فيه نسختين: الأقدم دي، والأحدث pharm.db
fs.copyFileSync(O+'pharm.db',O+'orphan.db');const o=new DatabaseSync(O+'orphan.db');o.exec("insert into inventory values (99999, 999999, 12, '2028-01-15')");o.close();
fs.mkdirSync(O+'many',{recursive:true});for(const [n,f,t] of [['backup_old.db','orphan.db',Date.UTC(2026,0,5)],['backup_new.db','pharm.db',Date.UTC(2026,5,5)]]){fs.copyFileSync(O+f,O+'many/'+n);fs.utimesSync(O+'many/'+n,t/1000,t/1000);}
// وفولدر فيه النوعين: نسخة مفكوكة قديمة، وبعدها نسخة كاملة مضغوطة، وبعدها ملف فروق صغير مضغوط: الكاملة الأحدث هي اللي تتاخد
fs.mkdirSync(O+'mixed/today',{recursive:true});{const zl=require('zlib');for(const [n,b,t] of [['full_old.db',fs.readFileSync(O+'orphan.db'),Date.UTC(2026,0,5)],['today/full.db.gz',zl.gzipSync(fs.readFileSync(O+'pharm.db')),Date.UTC(2026,5,5)],['today/diff.db.gz',zl.gzipSync(fs.readFileSync(O+'pharm.db').subarray(0,4096)),Date.UTC(2026,5,6)]]){fs.writeFileSync(O+'mixed/'+n,b);fs.utimesSync(O+'mixed/'+n,t/1000,t/1000);}}
// الصلاحية في كارت الصنف (شهر/يوم/سنة، وكلها أول الشهر) والرصيد في جدول المخزن، وتليفونات مكتوبة بفواصل
{try{fs.unlinkSync(O+'cards.db');}catch{}const k=new DatabaseSync(O+'cards.db');k.exec('create table drugs(id integer primary key,name text,price real,expiry_date text);create table stock(id integer primary key,drug_id integer,quantity real);create table customers(id integer primary key,name text,phone text,balance real);begin');
for(let i=1;i<=36;i++){k.prepare('insert into drugs values(?,?,?,?)').run(i+300,`DEMOCARD ${i} 20 TAB`,20+i,`${1+i%12}/1/${2028+i%2}`);k.prepare('insert into stock values(?,?,?)').run(i,i+300,2+i%5);}
['010-12345678','0100 123 4567','010 1234 5678','+20 100 123 4568','02-23456789','01001234569 / 01112345670','01001234571 منزل 2','1001234572'].forEach((p,i)=>k.prepare('insert into customers values(?,?,?,?)').run(i+1,`عميل كارت ${i+1}`,p,10+i));k.exec('commit');k.close();}
console.log('dbf sqlite ok'); }
// نسخة فارما فلاي متألّفة: نفس عينة اختبار الربط (agza/tests/map-sample.sql) بلغة SQL Server، samples.ps1 بيعمل منها .bak
let p=fs.readFileSync(path.join(__dirname,'../../tests/map-sample.sql'),'utf8').replace(/^--.*$/gm,'').replace(/ --.*$/gm,'').replace(/^\\set.*$/gm,'').replace(/create schema pf_raw;/,'').replace(/pf_raw\./g,'dbo.');
p=p.replace(/timestamp without time zone/g,'datetime').replace(/double precision/g,'float').replace(/\bboolean\b/g,'bit').replace(/" text\b/g,'" nvarchar(200)').replace(/\btrue\b/g,'1').replace(/\bfalse\b/g,'0').replace(/'((?:[^']|'')*)'/g,"N'$1'");
// رصيد فارما فلاي (Work) زي ما بيطلع من حركات العينة
p+='\ninsert into dbo."Work" ("ID", "item_id", "Packs", "Units", "StoreID") values '+[[501,6],[502,-16],[503,-2],[504,-5],[505,-3],[506,-6],[507,-2]].map((w,i)=>`(${i+1}, ${w[0]}, 0, ${w[1]}, 1)`).join(', ')+';\n';
fs.writeFileSync(O+'pharmafly.sql','\ufeffset quoted_identifier on;\n'+p);console.log('pharmafly sql ok');
