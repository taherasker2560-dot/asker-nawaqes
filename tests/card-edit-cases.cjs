// What a field of a card in PharmaFly may hold: [card, field, what is typed, what is kept (null = refused)]. Asked of the server's function (card-edit-migration.cjs) and of the page's (card-edit.cjs): both keep the same. Made-up data only
module.exports=[
  ['cust','name','  عميل   تجربة ','عميل تجربة'],['cust','name','اب',null],['cust','name','عميل [1]',null],['cust','name','عميل (بيت) 2/3 *','عميل (بيت) 2/3 *'],['cust','nope','1',null],['cust','price','1',null],
  ['cust','disc','9.90','9.9'],['cust','disc','101',null],['cust','disc','0',''],['cust','disc','',''],['cust','disc','-5',null],['cust','max','1500.255',null],['cust','max','1500.25','1500.25'],
  ['cust','sub','1','1'],['cust','sub','0',''],['cust','sub','yes',null],['cust','tel',' 01000000002\n01000000001\n\n01000000002','01000000001\n01000000002'],['cust','tel','0100-1',null],['cust','tel','',''],
  ['vendor','short','abc','ABC'],['vendor','short','TOOLONG',null],['vendor','short','',null],['vendor','bld','1234567',null],['vendor','cheque','',''],
  ['item','name','alpha 20mg tab','ALPHA 20MG TAB'],['item','units','0',null],['item','units','1.5',null],['item','units','30','30'],['item','price','12.5','12.5'],['item','price','12.555',null],
  ['item','cat','3','3'],['item','cat','x',null],['item','refs','622abc',null],['item','refs','6220000000017','6220000000017'],['item','cost','12.345','12.345'],['item','cost','12.3456',null],['item','kit','1','1'],
  ['item','gen','11 500\n4 2.50\n 4  2.5 ','11 500\n4 2.5'],['item','gen','4 0','4'],['item','gen','4 5\n4 10',null],['item','gen','x 5',null],['item','gen','',''],['item','comp','9 2 0\n10 1 0','10 1 0\n9 2 0'],['item','comp','9 0 0',null],['item','comp','9 2',null],['item','zero','1',null],['cat','name','abc',null]];
