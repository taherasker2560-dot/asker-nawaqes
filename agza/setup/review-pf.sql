-- أرقام فارما فلاي (من النسخة نفسها) قدام أرقام أجزا بعد النقل
with cmp as (select summary j from ph.compare_runs order by data_at desc, 1 limit 1),
v(o, label, pf, book) as (
  select 1, 'الأصناف', (select count(*)::numeric from pf_raw."Items"), (select count(*)::numeric from ph.items)
  union all select 2, 'أصناف ليها رصيد',
    (select count(*) from (select item_code from stage.current_stock group by 1 having sum(qty_units) > 0) x),
    (select count(*) from (select item_id from ph.stock_balances group by 1 having sum(qty_units) > 0) x)
  union all select 3, 'فواتير البيع', (select count(*) from stage.sales where kind = 'sale'), (select count(*) from ph.sales)
  union all select 4, 'مرتجعات البيع', (select count(*) from stage.sales where kind = 'return'), (select count(*) from ph.sale_returns)
  union all select 5, 'فواتير الشراء', (select count(*) from stage.purchases where not is_return), (select count(*) from ph.purchase_invoices)
  union all select 6, 'مرتجعات الشراء', (select count(*) from stage.purchases where is_return), (select count(*) from ph.purchase_returns)
  union all select 7, 'العملاء', (select count(*) from stage.customers), (select count(*) from ph.customers where legacy_id is not null)
  union all select 8, 'حسابات العملاء', (select round(coalesce(sum(balance), 0), 2) from stage.current_balances where party_type = 'customer'),
    (select round(coalesce(sum(balance), 0), 2) from ph.party_balances where party_type = 'customer')
  union all select 9, 'الموردين', (select count(*) from stage.suppliers), (select count(*) from ph.suppliers where legacy_id is not null)
  union all select 10, 'الخزن اللي رصيدها مختلف', 0, (select (j #>> '{cash,differ}')::numeric from cmp where jsonb_typeof(j -> 'cash') = 'object')
  union all select 11, 'أصناف رصيدها مختلف', 0, (select (j #>> '{stock,differ}')::numeric from cmp)
  union all select 12, 'عملاء حسابهم مختلف', 0, (select (j #>> '{customers,differ}')::numeric from cmp)
  union all select 13, 'موردين حسابهم مختلف', 0, (select (j #>> '{suppliers,differ}')::numeric from cmp))
select jsonb_build_object('source', 'pharmafly', 'rows', jsonb_agg(jsonb_build_array(label, pf, coalesce(book, 0)) order by o), 'compare', (select j from cmp)) from v;
