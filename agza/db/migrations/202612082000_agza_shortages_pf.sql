-- 202612082000_agza_shortages_pf — أجزا (2026-12-08): «تقرير النواقص» Ctrl+F3 بقى نسخة من «مولد تقرير النواقص» في فارما فلاي،
-- بأقسامه الأربعة وعملياته (طلبه: «فين النواقص العامة، وفين نواقص كل الشركات، وفين الحقائب … وازاي هعلم امر الشراء»).
--   كارت الصنف (زي فارما فلاي، Items):
--     reorder_general = «نواقص عامة» (ReorderDifficult) · reorder_visible = «نواقص كل الشركات» (ReOrderVisible)
--     bag_id = «حقيبة مورد» (VendorIDBag، كارت مورد) · reorder_note = «ملاحظات» التقرير (ReOrderStatus: «طلب من AMG يوم 08-12»)
--   القوايم:
--     all     = «لكل الشركات الموردة»: reorder_visible (حتى لو عليه حقيبة: المتأجل، زي ما اتشاف 11-15) · vendor = نفسها لمورد الصنف ده بس («لشركة معينة»)
--     bag     = «حقيبة شركة»: أصناف الحقيبة (حتى المتأجل) · general = «النواقص العامة»
--     العامة مابتظهرش في غيرها (في فارما فلاي ولا صنف عام عليه حقيبة أو «كل الشركات»).
--   الناقص:
--     العامة (اتطابقت 491/491): الموجود <= 0، أو أقل من الحد الأدنى، أو أقل من المتوسط.
--     الباقي (قاعدة حقيبة فارما فلاي، زي صفحة الحقائب في السيستم): الموجود < 1، أو حد أدنى والموجود <= الحد، أو أقل من نص المتوسط.
--     الموجود = العلب (كل المخازن) · المتوسط = مبيعات آخر 30 يوم بالعلبة ناقص المرتجع · المطلوب = أكبر من (1 ، نص المتوسط مقرّب - الموجود).
--   العمليات (على دفتر أجزا بس، فارما فلاي مابيتلمسش):
--     «ط» + «الى حقيبة مورد» = الحقيبة دي وتطلع من «كل الشركات» · «الى النواقص العادية» = من غير حقيبة وترجع «كل الشركات»
--     «ن» (لما التقرير يتقفل) = «نواقص عامة» بس · المربع اليمين = يتشال من النواقص كلها (المالك بس، قراره هو)
--     «تحويل الى امر شراء» = أمر شراء للمورد بالأصناف المعلّمة وكمياتها، والصنف يتكتب عليه «طلب من <الاختصار> يوم <اليوم-الشهر>».
-- الرجوع: drop function ph.shortages(jsonb), ph.shortage_lists(), ph.shortage_move(jsonb), ph.shortage_general(jsonb),
--   ph.shortage_remove(jsonb), ph.shortage_po(jsonb); delete from ph.menu_rpcs where path like 'rpc/shortage%';
--   alter table ph.items drop column reorder_visible, drop column bag_id, drop column reorder_note;
--   alter table stage.items drop column reorder_visible, drop column bag_code, drop column reorder_note;
--   ثم ph.report_shortages() و ph.import_item_flags() من 202612080500.

alter table stage.items add column reorder_visible boolean not null default false, add column bag_code text, add column reorder_note text;
alter table ph.items add column reorder_visible boolean not null default false,
  add column bag_id integer references ph.suppliers (id),
  add column reorder_note text check (char_length(reorder_note) <= 200);
create index items_reorder_visible on ph.items (id) where reorder_visible;
create index items_bag on ph.items (bag_id) where bag_id is not null;

-- النقل (بعد ph.import_history): علامات النواقص وحد الطلب والملاحظة من كارت الصنف
create or replace function ph.import_item_flags() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.items i set reorder_general = s.reorder_general, min_stock = greatest(0, round(s.min_stock, 2)),
         reorder_visible = s.reorder_visible and not s.reorder_general,
         bag_id = case when s.reorder_general then null else (select su.id from ph.suppliers su where su.legacy_id = s.bag_code) end,
         reorder_note = nullif(left(btrim(coalesce(s.reorder_note, '')), 200), '')
  from stage.items s
  where s.code = i.id and (s.reorder_general or s.min_stock > 0 or s.reorder_visible or s.bag_code is not null or s.reorder_note is not null);
  select jsonb_build_object('reorder_general', (select count(*) from ph.items where reorder_general),
                            'min_stock', (select count(*) from ph.items where min_stock > 0),
                            'reorder_visible', (select count(*) from ph.items where reorder_visible),
                            'bags', (select count(*) from ph.items where bag_id is not null),
                            'notes', (select count(*) from ph.items where reorder_note is not null)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('item_flags', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_item_flags() from public, anon, authenticated;

-- ------------------------------------------------------------------ «مولد تقرير النواقص»: الحقائب وعدد أصنافها (زي «اختيار المورد»)
create function ph.shortage_lists() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when ph.has_role(array['owner', 'manager', 'pharmacist']) then jsonb_build_object(
    'all', (select count(*) from ph.items where reorder_visible and not reorder_general and id <> 1),
    'general', (select count(*) from ph.items where reorder_general and id <> 1),
    'bags', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'legacy_id', s.legacy_id, 'name', s.name, 'short', s.short, 'n', b.n) order by b.n desc, s.name)
                      from (select bag_id, count(*) as n from ph.items where bag_id is not null and not reorder_general and id <> 1 group by 1) b
                      join ph.suppliers s on s.id = b.bag_id), '[]'::jsonb))
  else null end
$$;
revoke all on function ph.shortage_lists() from public, anon;
grant execute on function ph.shortage_lists() to authenticated;

-- ------------------------------------------------------------------ التقرير نفسه (بأعمدة فارما فلاي)
-- p: {list: all|vendor|bag|general, id: المورد أو الحقيبة, category_id, main_category_id}
create function ph.shortages(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_list text := coalesce(nullif(p ->> 'list', ''), 'all');
  v_id   integer := nullif(p ->> 'id', '')::integer;
  v_cat  smallint := nullif(p ->> 'category_id', '')::smallint;
  v_main smallint := nullif(p ->> 'main_category_id', '')::smallint;
  v_tz   text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_day  date;
  v_from timestamptz;
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_list not in ('all', 'vendor', 'bag', 'general') then raise exception 'نوع التقرير مش معروف'; end if;
  if v_list = 'vendor' and v_id is null then raise exception 'اختار الشركة'; end if;
  if v_list = 'bag' and v_id is null then raise exception 'اختار الحقيبة'; end if;
  v_day := (coalesce((select max(at) from ph.sales where status = 'posted'), now()) at time zone v_tz)::date;
  v_from := (v_day - 29)::timestamp at time zone v_tz;
  with f as (
    select i.id, i.name_en, i.public_price, i.pack_parts, i.min_stock, i.supplier_id, i.reorder_note, i.reorder_general,
           i.reorder_visible, i.bag_id
    from ph.items i
    where i.id <> 1
      and case v_list when 'general' then i.reorder_general
                      when 'bag' then i.bag_id = v_id and not i.reorder_general
                      when 'vendor' then i.reorder_visible and not i.reorder_general and i.supplier_id = v_id
                      else i.reorder_visible and not i.reorder_general end
      and (v_cat is null or i.category_id = v_cat) and (v_main is null or i.main_category_id = v_main)
  ),
  have as (
    select b.item_id, sum(b.qty_units) as units from ph.stock_balances b join f on f.id = b.item_id group by 1
  ),
  sold as (
    select x.item_id, sum(x.units) as units from (
      select l.item_id, l.qty_units as units from ph.sales s join ph.sale_lines l on l.sale_id = s.id
      where s.business_day >= v_day - 31 and s.status = 'posted' and s.at >= v_from and l.item_id in (select id from f)
      union all
      select rl.item_id, -rl.qty_units from ph.sale_returns r join ph.sale_return_lines rl on rl.return_id = r.id
      where r.business_day >= v_day - 31 and r.at >= v_from and rl.item_id in (select id from f)
    ) x group by 1
  ),
  c as (
    select f.*, round(coalesce(h.units, 0) / f.pack_parts, 1) as have, coalesce(so.units, 0) / f.pack_parts as sold
    from f left join have h on h.item_id = f.id left join sold so on so.item_id = f.id
  ),
  s as (
    select c.* from c
    where case when v_list = 'general' then c.have <= 0 or c.have < c.min_stock or c.have < round(c.sold)
               else c.have < 1 or (c.min_stock > 0 and c.have <= c.min_stock) or c.have < c.sold / 2 end
  )
  select jsonb_build_object('day', v_day, 'list', v_list, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', s.id, 'name', s.name_en, 'need', round(greatest(1, round(s.sold / 2) - s.have), 1), 'price', s.public_price,
           'have', s.have, 'avg', round(s.sold), 'min', s.min_stock, 'supplier', sup.short, 'supplier_name', sup.name,
           'note', s.reorder_note, 'general', s.reorder_general, 'postponed', s.reorder_visible and s.bag_id is not null,
           'last_supplier', lb.short, 'last_discount', lb.pct)
           order by s.name_en, s.id), '[]'::jsonb))
  into v_res
  from s
  left join ph.suppliers sup on sup.id = s.supplier_id
  left join lateral (
    select su.short, round(pl.real_discount * 100, 1) as pct
    from ph.purchase_invoice_lines pl join ph.purchase_invoices pi on pi.id = pl.invoice_id
    join ph.suppliers su on su.id = pi.supplier_id
    where pl.item_id = s.id and pi.status = 'posted'
    order by pi.invoice_date desc, pi.id desc, pl.id desc limit 1
  ) lb on true;
  return v_res;
end $$;
revoke all on function ph.shortages(jsonb) from public, anon;
grant execute on function ph.shortages(jsonb) to authenticated;

-- «تقرير النواقص» القديم (العامة بس) اتشال: ph.shortages('{"list":"general"}') بداله
drop function ph.report_shortages();
delete from ph.menu_rpcs where path = 'rpc/report_shortages';

-- أصناف العملية: أرقام موجودة، من غير تكرار، 2000 بالكتير
create function ph.shortage_ids(p jsonb) returns bigint[]
language plpgsql stable security definer set search_path = '' as $$
declare v bigint[];
begin
  select array_agg(distinct x::bigint) into v from jsonb_array_elements_text(coalesce(p, '[]'::jsonb)) x;
  if coalesce(array_length(v, 1), 0) = 0 then raise exception 'علّم صنف واحد على الأقل'; end if;
  if array_length(v, 1) > 2000 then raise exception 'أصناف كتير في مرة واحدة (2000 بالكتير)'; end if;
  if exists (select 1 from unnest(v) u where not exists (select 1 from ph.items i where i.id = u)) then raise exception 'صنف مش موجود'; end if;
  return v;
end $$;
revoke all on function ph.shortage_ids(jsonb) from public, anon, authenticated;

-- «الى حقيبة مورد» {ids, to: 'bag', bag_id} · «الى النواقص العادية» {ids, to: 'normal'}
create function ph.shortage_move(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ids bigint[];
  v_to  text := p ->> 'to';
  v_bag ph.suppliers;
  v_n   integer;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  v_ids := ph.shortage_ids(p -> 'ids');
  if v_to = 'bag' then
    select * into v_bag from ph.suppliers where id = nullif(p ->> 'bag_id', '')::integer;
    if v_bag.id is null then raise exception 'اختار المورد'; end if;
    if not v_bag.active then raise exception 'المورد ده متوقف'; end if;
    update ph.items set bag_id = v_bag.id, reorder_visible = false, reorder_general = false, updated_at = now() where id = any (v_ids);
  elsif v_to = 'normal' then
    update ph.items set bag_id = null, reorder_visible = true, reorder_general = false, updated_at = now() where id = any (v_ids);
  else
    raise exception 'التحويل لفين؟';
  end if;
  get diagnostics v_n = row_count;
  return jsonb_build_object('n', v_n, 'to', v_to, 'bag', case when v_to = 'bag' then v_bag.name end);
end $$;
revoke all on function ph.shortage_move(jsonb) from public, anon;
grant execute on function ph.shortage_move(jsonb) to authenticated;

-- «ن» لما التقرير يتقفل: {on: [...]} للنواقص العامة · {off: [...]} من العامة لـ«كل الشركات»
create function ph.shortage_general(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_on  bigint[];
  v_off bigint[];
  v_a   integer := 0;
  v_b   integer := 0;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if jsonb_array_length(coalesce(p -> 'on', '[]')) > 0 then
    v_on := ph.shortage_ids(p -> 'on');
    update ph.items set reorder_general = true, reorder_visible = false, bag_id = null, updated_at = now() where id = any (v_on);
    get diagnostics v_a = row_count;
  end if;
  if jsonb_array_length(coalesce(p -> 'off', '[]')) > 0 then
    v_off := ph.shortage_ids(p -> 'off');
    update ph.items set reorder_general = false, reorder_visible = true, updated_at = now() where id = any (v_off) and reorder_general;
    get diagnostics v_b = row_count;
  end if;
  return jsonb_build_object('on', v_a, 'off', v_b);
end $$;
revoke all on function ph.shortage_general(jsonb) from public, anon;
grant execute on function ph.shortage_general(jsonb) to authenticated;

-- المربع اليمين: الصنف يتشال من النواقص كلها. قرار المالك بس
create function ph.shortage_remove(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id bigint := nullif(p ->> 'id', '')::bigint;
begin
  if not ph.has_role(array['owner']) then
    raise exception 'شيل صنف من النواقص للمالك بس' using errcode = '42501';
  end if;
  update ph.items set reorder_general = false, reorder_visible = false, bag_id = null, updated_at = now() where id = v_id;
  if not found then raise exception 'صنف مش موجود'; end if;
  return jsonb_build_object('id', v_id);
end $$;
revoke all on function ph.shortage_remove(jsonb) from public, anon;
grant execute on function ph.shortage_remove(jsonb) to authenticated;

-- «تحويل الى امر شراء»: {supplier_id, lines: [{id, packs}]} ← أمر شراء (اتطلب) + «طلب من X يوم 08-12» على كل صنف
create function ph.shortage_po(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_tz   text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_sup  ph.suppliers;
  v_id   bigint;
  v_no   text;
  v_note text;
  v_n    integer;
  v_txt  text;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select * into v_sup from ph.suppliers where id = nullif(p ->> 'supplier_id', '')::integer;
  if v_sup.id is null then raise exception 'اختار المورد'; end if;
  if not v_sup.active then raise exception 'المورد ده متوقف'; end if;
  if jsonb_typeof(p -> 'lines') is distinct from 'array' or jsonb_array_length(p -> 'lines') = 0 then raise exception 'علّم صنف واحد على الأقل'; end if;
  if jsonb_array_length(p -> 'lines') > 2000 then raise exception 'أصناف كتير في مرة واحدة (2000 بالكتير)'; end if;
  if exists (select 1 from jsonb_array_elements(p -> 'lines') l
             where not exists (select 1 from ph.items i where i.id = nullif(l ->> 'id', '')::bigint)
                or coalesce(nullif(l ->> 'packs', '')::numeric, 0) <= 0 or (l ->> 'packs')::numeric > 100000) then
    raise exception 'سطر فيه صنف مش موجود أو كمية مش مظبوطة';
  end if;
  insert into ph.purchase_orders (no, supplier_id, status, sent_at)
  values (ph.next_doc_no('PO', (select id from ph.branches order by id limit 1)), v_sup.id, 'sent', now())
  returning id, no into v_id, v_no;
  insert into ph.purchase_order_lines (order_id, item_id, packs)
  select v_id, (l ->> 'id')::bigint, max(round((l ->> 'packs')::numeric, 2))
  from jsonb_array_elements(p -> 'lines') l group by 2;
  get diagnostics v_n = row_count;
  v_note := 'طلب من ' || coalesce(nullif(btrim(v_sup.short), ''), v_sup.name) || ' يوم ' || to_char(now() at time zone v_tz, 'DD-MM');
  update ph.items set reorder_note = left(v_note, 200), updated_at = now() where id in (select item_id from ph.purchase_order_lines where order_id = v_id);
  select 'أمر شراء ' || v_no || E'\n' || v_sup.name || E'\n' ||
         string_agg(i.name_en || ' × ' || trim(to_char(pl.packs, 'FM999990.##')), E'\n' order by i.name_en)
  into v_txt
  from ph.purchase_order_lines pl join ph.items i on i.id = pl.item_id where pl.order_id = v_id;
  update ph.purchase_orders set message_text = left(v_txt, 20000) where id = v_id;
  return jsonb_build_object('id', v_id, 'no', v_no, 'n', v_n, 'supplier', v_sup.name, 'note', v_note, 'text', v_txt);
end $$;
revoke all on function ph.shortage_po(jsonb) from public, anon;
grant execute on function ph.shortage_po(jsonb) to authenticated;

insert into ph.menu_rpcs (path, keys) values
  ('rpc/shortages', '{rep-shortages}'), ('rpc/shortage_lists', '{rep-shortages}'), ('rpc/shortage_move', '{rep-shortages}'),
  ('rpc/shortage_general', '{rep-shortages}'), ('rpc/shortage_remove', '{rep-shortages}'), ('rpc/shortage_po', '{rep-shortages}');
