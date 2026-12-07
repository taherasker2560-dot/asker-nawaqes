-- 202612071700_agza_purchase_screen — أجزا المرحلة 3 (2026-12-07): شاشة «فواتير مشتريات» (Ctrl+P) و«مرتجع مشتريات»، زي فارما فلاي.
--   1) ph.purchase_item: الصنف بكوده أو باركوده لشاشة الشرا: سعره وأجزاؤه والموجود، «له تاريخ» من تاريخه، وآخر شرا ليه (من نفس المورد
--      لو فيه) بخصمه وتكلفته، والصلاحيات اللي عليها رصيد في المخزن (للمرتجع، المنتهية كمان).
--   2) ph.save_purchase: الفاتورة كلها في نداء واحد. التكلفة = العدد × السعر × (1 − الخصم الأساسي) × (1 − الخصم الإضافي)، والبونص من غير
--      تكلفة (زي CostPrice). «اجمالي قيمة الفاتورة» اللي اتكتب في شباك «انهاء» = إجمالي الفاتورة، والفرق عن مجموع السطور على الفاتورة كلها.
--      السطر اللي عليه «−» (إشعار) بيفضل في الفاتورة وبيترجع للمورد في مرتجع مربوط بيها برقم «~» زي فارما فلاي (الفاتورة بإجماليها،
--      والمرتجع بتكلفة السطر)، ومش بيتحسب شرا في قانون التكلفة (زي السطر Returned في فارما فلاي).
--   3) ph.save_purchase_return: «اشعار مرتجع مشتريات» المستقل: الصلاحية من الموجود في المخزن المختار، والقيمة بنفس حساب الخصم،
--      و«الاجمالي المطبوع» = إجمالي المرتجع.
--   ترحيل المرتجع بقى في ph.book_purchase_return (من غير شرط الدور): post_purchase_return بتشرط المالك أو المدير زي الأول، وإشعار
--   الفاتورة بيترحّل بدور اللي بيدخّل الفاتورة (الصيدلي بيدخّل فواتير، وفارما فلاي مابيمنعوش من الإشعار).
-- الرجوع: drop function ph.save_purchase_return(jsonb), ph.save_purchase(jsonb), ph.purchase_item(text, integer, smallint);
--   post_purchase_return من 202612062000_agza_supplier_amounts؛ drop function ph.book_purchase_return(bigint);
--   alter table ph.purchase_returns drop column purchase_id, drop column return_date, drop column client_uuid;
--   alter table ph.purchase_invoices drop column note, drop column client_uuid.

alter table ph.purchase_invoices
  add column client_uuid uuid unique,                                          -- الشاشة: لو النت قطع واتبعتت تاني مابتتسجلش مرتين
  add column note text check (char_length(note) <= 300);                       -- «ملاحظات على الفاتورة»
alter table ph.purchase_returns
  add column client_uuid uuid unique,
  add column return_date date,                                                 -- «تاريخ الاشعار» (المنقول من فارما فلاي فاضي)
  add column purchase_id bigint references ph.purchase_invoices (id);          -- إشعار جوه فاتورة شرا («−» على السطر)

-- -----------------------------------------------------------------------------------------------------
create function ph.purchase_item(q text, p_supplier integer default null, p_location smallint default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  with hit as (
    select coalesce(
      (select b.item_id from ph.item_barcodes b where b.barcode = btrim(q)),
      (select i.id from ph.items i where btrim(q) ~ '^[0-9]{1,15}$' and i.id = btrim(q)::bigint)
    ) as id
  ), loc as (
    select coalesce(p_location, (select l.id from ph.locations l where l.is_default_sale order by l.id limit 1)) as id
  )
  select jsonb_build_object(
    'id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'pack_parts', i.pack_parts, 'unit_name', i.unit_name,
    'price', i.public_price, 'active', i.active, 'track_stock', i.track_stock, 'pass_through', i.pass_through,
    'onhand', coalesce((select o.units from ph.v_onhand o where o.item_id = i.id), 0),
    -- «له تاريخ»: الدفتر مافيهوش العلامة، فمن تاريخ الصنف: صلاحية متسجلة قبل كده = نعم، تشغيلات من غير صلاحية بس = لأ، مفيش = مش معروف
    'has_expiry', case when exists (select 1 from ph.batches b where b.item_id = i.id and b.expiry is not null) then true
                       when exists (select 1 from ph.batches b where b.item_id = i.id) then false end,
    -- آخر شرا (من نفس المورد لو اشترى منه): الخصم = 1 − التكلفة ÷ (العدد × السعر)، والبونص لوحده
    'last', (select jsonb_build_object('day', h.invoice_date, 'supplier_id', h.supplier_id, 'supplier', s.name,
                                       'same_supplier', h.supplier_id is not distinct from p_supplier,
                                       'price', l.public_price, 'packs', l.packs, 'bonus', l.bonus_packs,
                                       'pack_cost', round(l.cost_total / l.packs, 3),
                                       'disc', least(100, greatest(0, round(100 * (1 - l.cost_total / (l.packs * l.public_price)), 4))))
             from ph.purchase_invoice_lines l
             join ph.purchase_invoices h on h.id = l.invoice_id and h.status = 'posted'
             join ph.suppliers s on s.id = h.supplier_id
             where l.item_id = i.id and l.cost_total > 0
             order by (h.supplier_id is not distinct from p_supplier) desc, h.invoice_date desc, l.id desc
             limit 1),
    -- الصلاحيات اللي عليها رصيد في المخزن (المرتجع بيختار منها؛ المنتهية كمان: هي أكتر حاجة بترجع)
    'batches', coalesce((
      select jsonb_agg(jsonb_build_object('batch_id', sb.batch_id, 'expiry', bt.expiry, 'qty', sb.qty_units) order by bt.expiry nulls last, bt.id)
      from ph.stock_balances sb
      join ph.batches bt on bt.id = sb.batch_id
      where sb.item_id = i.id and sb.location_id = (select loc.id from loc) and sb.qty_units > 0), '[]'::jsonb))
  from hit h
  join ph.items i on i.id = h.id
  where ph.has_role(array['owner', 'manager', 'pharmacist'])
$$;
comment on function ph.purchase_item(text, integer, smallint) is 'شاشة الشرا: الصنف بكوده أو باركوده، بسعره و«له تاريخ» وآخر شرا ليه وصلاحياته في المخزن';

-- -----------------------------------------------------------------------------------------------------
-- ترحيل المرتجع من غير شرط الدور (اللي بينادي هو اللي بيشرط): نفس post_purchase_return في 202612062000 بالظبط
create function ph.book_purchase_return(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare
  r       ph.purchase_returns;
  l       ph.purchase_return_lines;
  bt      ph.batches;
  v_value numeric;
  v_total numeric := 0;
  v_branch smallint;
begin
  select * into strict r from ph.purchase_returns where id = p_id for update;
  if r.status <> 'draft' then raise exception 'المرتجع ده اترحّل قبل كده'; end if;
  for l in select * from ph.purchase_return_lines where return_id = p_id loop
    select * into strict bt from ph.batches where id = l.batch_id;
    v_value := coalesce(l.value, round(coalesce(bt.unit_cost, 0) * l.qty_units, 2));
    insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
    values (bt.item_id, bt.id, r.location_id, -l.qty_units, bt.unit_cost, 'purchase_return', p_id);
    v_total := v_total + v_value;
  end loop;
  v_total := v_total + r.header_adjust;
  if v_total < 0 then raise exception 'إجمالي المرتجع بالسالب (%)', v_total; end if;
  if v_total > 0 then
    insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id)
    values ('supplier', r.supplier_id, -v_total, 'purchase_return', p_id);
  end if;
  select branch_id into v_branch from ph.locations where id = r.location_id;
  update ph.purchase_returns set status = 'posted', posted_at = now(), total = v_total, no = ph.next_doc_no('PR', v_branch)
   where id = p_id returning no into r.no;
  return r.no;
end $$;

create or replace function ph.post_purchase_return(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return ph.book_purchase_return(p_id);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- ph.save_purchase: فاتورة شرا كاملة في نداء واحد
-- {
--   "client_uuid": "…", "supplier_id": 10000, "supplier_doc_no": "11/26/1234", "invoice_date": "2026-12-07",
--   "net_total": 1234.5,  "note": "…",                         ← net_total = «اجمالي قيمة الفاتورة» (فاضي = مجموع السطور)
--   "lines": [{"item_id": 3, "packs": 2, "bonus": 0, "price": 40, "disc": 25, "disc2": 0, "expiry": "2028-05-28",
--              "set_price": false, "returned": false}]
-- }
--   price = السعر اللي الشاشة عرضته: مع set_price هو السعر الجديد اللي اتحفظ بـ I (وبيتكتب في كارت الصنف)، ومن غيرها لازم يبقى سعر
--   الكارت (لو اتغيّر من ساعة ما الصنف نزل بيترفض عشان يراجع). returned = «−» (إشعار).
-- -----------------------------------------------------------------------------------------------------
create function ph.save_purchase(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := (p ->> 'client_uuid')::uuid;
  v_inv   ph.purchase_invoices;
  v_old   ph.purchase_invoices;
  v_sup   ph.suppliers;
  v_doc   text := nullif(btrim(coalesce(p ->> 'supplier_doc_no', '')), '');
  v_date  date := coalesce((p ->> 'invoice_date')::date, ph.business_day());
  v_loc   smallint;
  l       jsonb;
  it      ph.items;
  r       record;
  v_packs numeric;
  v_bonus numeric;
  v_d1    numeric;
  v_d2    numeric;
  v_price numeric;
  v_exp   date;
  v_cost  numeric;
  v_back  boolean;
  v_lid   bigint;
  v_lids  bigint[] := '{}';
  v_sum   numeric := 0;
  v_net   numeric;
  v_no    text;
  v_ret   bigint;
  v_rno   text;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;

  -- نفس الفاتورة اتبعتت قبل كده (النت قطع بعد ما اتسجلت): رجّع اللي اتسجل
  select * into v_inv from ph.purchase_invoices where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('purchase_id', v_inv.id, 'no', v_inv.no, 'total', v_inv.total, 'repeat', true,
                              'return_no', (select x.no from ph.purchase_returns x where x.purchase_id = v_inv.id order by x.id limit 1));
  end if;

  select * into v_sup from ph.suppliers where id = (p ->> 'supplier_id')::integer;
  if not found then raise exception 'اختار المورد'; end if;
  if not v_sup.active then raise exception 'المورد % موقوف', v_sup.name; end if;
  if v_doc is null then raise exception 'اكتب رقم فاتورة المورد'; end if;
  if char_length(v_doc) > 60 then raise exception 'رقم فاتورة المورد طويل: أقصاه 60 حرف'; end if;
  select * into v_old from ph.purchase_invoices where supplier_id = v_sup.id and supplier_doc_no = v_doc;
  if found then
    raise exception 'فاتورة المورد رقم % اتسجلت قبل كده على % (فاتورتنا %)', v_doc, v_sup.name, coalesce(v_old.no, 'مسودة') using errcode = '23505';
  end if;
  if v_date > current_date then raise exception 'تاريخ الفاتورة (%) بعد النهارده', v_date; end if;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'الفاتورة فاضية'; end if;
  select id into v_loc from ph.locations where is_default_sale order by id limit 1;
  if v_loc is null then raise exception 'مفيش مخزن افتراضي'; end if;

  insert into ph.purchase_invoices (supplier_id, supplier_doc_no, invoice_date, location_id, source, client_uuid, note)
  values (v_sup.id, v_doc, v_date, v_loc, 'ph', v_uuid, nullif(btrim(coalesce(p ->> 'note', '')), ''))
  returning * into v_inv;

  perform set_config('ph.price_source', 'purchase', true);
  for l in select * from jsonb_array_elements(p -> 'lines') loop
    select * into it from ph.items where id = (l ->> 'item_id')::bigint;
    if not found or not it.active then raise exception 'صنف مش موجود أو ملغى: %', l ->> 'item_id'; end if;
    if it.pass_through or not it.track_stock then raise exception '% مالوش مخزون: مايتشريش في فاتورة', it.name_en; end if;
    v_packs := coalesce((l ->> 'packs')::numeric, 0);
    v_bonus := coalesce((l ->> 'bonus')::numeric, 0);
    v_d1 := coalesce((l ->> 'disc')::numeric, 0);
    v_d2 := coalesce((l ->> 'disc2')::numeric, 0);
    v_back := coalesce((l ->> 'returned')::boolean, false);
    if v_packs <= 0 or v_packs <> round(v_packs, 2) then raise exception 'كمية غلط في %', it.name_en; end if;
    if v_bonus < 0 or v_bonus <> round(v_bonus, 2) then raise exception 'بونص غلط في %', it.name_en; end if;
    if v_d1 not between 0 and 100 or v_d2 not between 0 and 100 then raise exception 'الخصم في % لازم من 0 لـ 100', it.name_en; end if;

    -- السعر: سعر الصنف (سعر واحد زي فارما فلاي)، والسعر الجديد اللي اتحفظ بـ I بيتكتب في الكارت
    if coalesce((l ->> 'set_price')::boolean, false) then
      v_price := (l ->> 'price')::numeric;
      if v_price is null or v_price <= 0 then raise exception 'سعر غلط في %', it.name_en; end if;
      if it.public_price is distinct from v_price then
        update ph.items set public_price = v_price where id = it.id;
      end if;
    else
      -- السعر اللي الشاشة عرضته اتغيّر في الكارت من ساعتها: الحساب اللي قدامه مابقاش صح، يراجع الأول
      if it.public_price is not null and (l ->> 'price') is not null and (l ->> 'price')::numeric <> it.public_price then
        raise exception 'سعر % في الكارت اتغيّر (% بدل %): راجع الفاتورة واحفظ تاني', it.name_en, it.public_price, (l ->> 'price')::numeric;
      end if;
      v_price := coalesce(it.public_price, (l ->> 'price')::numeric);
    end if;
    if v_price is null or v_price <= 0 then raise exception '% مالوش سعر بيع: دوس I واكتب سعره', it.name_en; end if;

    v_exp := (l ->> 'expiry')::date;
    if v_exp is not null and v_exp < date_trunc('month', current_date)::date and not v_back then
      raise exception 'صلاحية % (%) فاتت', it.name_en, to_char(v_exp, 'MM/YYYY');
    end if;
    if v_exp is null and exists (select 1 from ph.batches b where b.item_id = it.id and b.expiry is not null) then
      raise exception '% له تاريخ صلاحية: اكتبه', it.name_en;
    end if;

    v_cost := round(v_packs * v_price * (1 - v_d1 / 100) * (1 - v_d2 / 100), 2);
    insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, expiry)
    values (v_inv.id, it.id, v_packs, v_bonus, v_price, v_cost, v_exp)
    returning id into v_lid;
    if v_back then v_lids := v_lids || v_lid; end if;
    v_sum := v_sum + v_cost;
  end loop;

  -- «اجمالي قيمة الفاتورة» = إجمالي الفاتورة؛ الفرق عن السطور على الفاتورة كلها (خصم إضافي بالسالب، تكاليف بالموجب)
  v_net := coalesce(round((p ->> 'net_total')::numeric, 2), v_sum);
  if v_net < 0 then raise exception 'إجمالي الفاتورة بالسالب'; end if;
  update ph.purchase_invoices set header_adjust = v_net - v_sum where id = v_inv.id;
  v_no := ph.post_purchase_invoice(v_inv.id);

  -- «−» (إشعار): السطر بيرجع للمورد كله (بالبونص) في مرتجع مربوط بالفاتورة، بتكلفة السطر
  if cardinality(v_lids) > 0 then
    insert into ph.purchase_returns (supplier_id, location_id, reason, credit_note_no, source, return_date, purchase_id)
    values (v_sup.id, v_loc, 'other', left('~' || v_doc, 60), 'ph', v_date, v_inv.id)
    returning id into v_ret;
    insert into ph.purchase_return_lines (return_id, batch_id, qty_units, value)
    select v_ret, pl.batch_id, (pl.packs + pl.bonus_packs) * it2.pack_parts, pl.cost_total
    from ph.purchase_invoice_lines pl join ph.items it2 on it2.id = pl.item_id
    where pl.id = any (v_lids);
    v_rno := ph.book_purchase_return(v_ret);
    -- والسطر اللي اترجع كله مش شرا في قانون التكلفة (زي Returned في فارما فلاي): نقطته تتشال
    for r in select pl.item_id, round(pl.cost_total / (pl.packs * greatest(it2.pack_parts, 1)), 4) as uc
             from ph.purchase_invoice_lines pl join ph.items it2 on it2.id = pl.item_id
             where pl.id = any (v_lids) and pl.cost_total > 0 loop
      delete from ph.item_cost_points
       where id = (select c.id from ph.item_cost_points c
                   where c.purchase_id = v_inv.id and c.item_id = r.item_id and c.unit_cost = r.uc order by c.id desc limit 1);
    end loop;
  end if;

  return jsonb_build_object('purchase_id', v_inv.id, 'no', v_no, 'total', v_net, 'lines_total', v_sum,
                            'header_adjust', v_net - v_sum, 'return_no', v_rno, 'repeat', false);
end $$;
comment on function ph.save_purchase(jsonb) is 'شاشة «فواتير مشتريات»: الفاتورة كلها في نداء واحد، والسطر اللي عليه «−» بيرجع للمورد في إشعار مربوط';

-- -----------------------------------------------------------------------------------------------------
-- ph.save_purchase_return: «اشعار مرتجع مشتريات» المستقل
-- {
--   "client_uuid": "…", "supplier_id": 10000, "credit_note_no": "12/26/5", "return_date": "2026-12-07", "location_id": 1,
--   "net_total": 100,                                          ← «الاجمالي المطبوع» (فاضي = مجموع السطور)
--   "lines": [{"item_id": 3, "batch_id": 77, "packs": 1, "bonus": 0, "price": 40, "disc": 25, "disc2": 0}]
-- }
--   الكمية من الصلاحية المختارة في المخزن ده ومش أكتر من الموجود فيها. السبب «صلاحية» لو كل اللي راجع منتهي، وغير كده «تاني».
-- -----------------------------------------------------------------------------------------------------
create function ph.save_purchase_return(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := (p ->> 'client_uuid')::uuid;
  v_ret   ph.purchase_returns;
  v_sup   ph.suppliers;
  v_loc   ph.locations;
  v_doc   text := nullif(btrim(coalesce(p ->> 'credit_note_no', '')), '');
  v_date  date := coalesce((p ->> 'return_date')::date, ph.business_day());
  l       jsonb;
  it      ph.items;
  bt      ph.batches;
  r       record;
  v_packs numeric;
  v_bonus numeric;
  v_d1    numeric;
  v_d2    numeric;
  v_price numeric;
  v_value numeric;
  v_acc   jsonb := '{}';
  v_key   text[];
  v_have  numeric;
  v_exp   boolean := true;
  v_sum   numeric := 0;
  v_net   numeric;
  v_no    text;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  select * into v_ret from ph.purchase_returns where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('return_id', v_ret.id, 'no', v_ret.no, 'total', v_ret.total, 'repeat', true);
  end if;

  select * into v_sup from ph.suppliers where id = (p ->> 'supplier_id')::integer;
  if not found then raise exception 'اختار المورد'; end if;
  if (p ->> 'location_id') is not null then
    select * into v_loc from ph.locations where id = (p ->> 'location_id')::smallint;
  else
    select * into v_loc from ph.locations where is_default_sale order by id limit 1;
  end if;
  if v_loc.id is null then raise exception 'اختار المخزن'; end if;
  if char_length(v_doc) > 60 then raise exception 'رقم الاشعار طويل: أقصاه 60 حرف'; end if;
  if v_date > current_date then raise exception 'تاريخ الاشعار (%) بعد النهارده', v_date; end if;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'المرتجع فاضي'; end if;

  -- السطور: نفس الصلاحية في أكتر من سطر بتتجمع (المرتجع في الدفتر سطر لكل تشغيلة)
  for l in select * from jsonb_array_elements(p -> 'lines') loop
    select * into it from ph.items where id = (l ->> 'item_id')::bigint;
    if not found then raise exception 'صنف مش موجود: %', l ->> 'item_id'; end if;
    select * into bt from ph.batches where id = (l ->> 'batch_id')::bigint and item_id = it.id;
    if not found then raise exception 'اختار صلاحية % من الموجود', it.name_en; end if;
    v_packs := coalesce((l ->> 'packs')::numeric, 0);
    v_bonus := coalesce((l ->> 'bonus')::numeric, 0);
    v_d1 := coalesce((l ->> 'disc')::numeric, 0);
    v_d2 := coalesce((l ->> 'disc2')::numeric, 0);
    if v_packs <= 0 or v_packs <> round(v_packs, 2) then raise exception 'كمية غلط في %', it.name_en; end if;
    if v_bonus < 0 or v_bonus <> round(v_bonus, 2) then raise exception 'بونص غلط في %', it.name_en; end if;
    if v_d1 not between 0 and 100 or v_d2 not between 0 and 100 then raise exception 'الخصم في % لازم من 0 لـ 100', it.name_en; end if;
    v_price := coalesce(nullif((l ->> 'price')::numeric, 0), it.public_price);
    if v_price is null or v_price < 0 then raise exception '% مالوش سعر بيع', it.name_en; end if;
    v_value := round(v_packs * v_price * (1 - v_d1 / 100) * (1 - v_d2 / 100), 2);
    v_key := array[bt.id::text];
    v_acc := jsonb_set(v_acc, v_key, jsonb_build_object(
      'q', coalesce((v_acc #>> (v_key || 'q'::text))::numeric, 0) + (v_packs + v_bonus) * it.pack_parts,
      'v', coalesce((v_acc #>> (v_key || 'v'::text))::numeric, 0) + v_value,
      'name', it.name_en, 'parts', it.pack_parts, 'x', bt.expiry));
    v_sum := v_sum + v_value;
  end loop;

  -- مايرجعش أكتر من الموجود في الصلاحية دي في المخزن ده
  for r in select e.key::bigint as batch_id, (e.value ->> 'q')::numeric as q, e.value ->> 'name' as name,
                  (e.value ->> 'parts')::numeric as parts, (e.value ->> 'x')::date as x
           from jsonb_each(v_acc) e loop
    select coalesce(max(sb.qty_units), 0) into v_have from ph.stock_balances sb where sb.batch_id = r.batch_id and sb.location_id = v_loc.id;
    if r.q > v_have then
      raise exception 'المرتجع من % (صلاحية %) أكتر من الموجود في %: الموجود % علبة', r.name,
        coalesce(to_char(r.x, 'MM/YYYY'), 'من غير'), v_loc.name, round(v_have / greatest(r.parts, 1), 2);
    end if;
    if r.x is null or r.x >= current_date then v_exp := false; end if;
  end loop;

  v_net := coalesce(round((p ->> 'net_total')::numeric, 2), v_sum);
  if v_net < 0 then raise exception 'إجمالي المرتجع بالسالب'; end if;
  insert into ph.purchase_returns (supplier_id, location_id, reason, credit_note_no, source, client_uuid, return_date, header_adjust)
  values (v_sup.id, v_loc.id, case when v_exp then 'expiry' else 'other' end, v_doc, 'ph', v_uuid, v_date, v_net - v_sum)
  returning * into v_ret;
  insert into ph.purchase_return_lines (return_id, batch_id, qty_units, value)
  select v_ret.id, e.key::bigint, (e.value ->> 'q')::numeric, (e.value ->> 'v')::numeric from jsonb_each(v_acc) e;
  v_no := ph.book_purchase_return(v_ret.id);
  return jsonb_build_object('return_id', v_ret.id, 'no', v_no, 'total', v_net, 'lines_total', v_sum, 'repeat', false);
end $$;
comment on function ph.save_purchase_return(jsonb) is 'شاشة «مرتجع مشتريات»: المرتجع كله في نداء واحد من الصلاحيات الموجودة في المخزن';

revoke all on function ph.book_purchase_return(bigint) from public, anon, authenticated;
revoke all on function ph.purchase_item(text, integer, smallint), ph.save_purchase(jsonb), ph.save_purchase_return(jsonb) from public, anon;
grant execute on function ph.purchase_item(text, integer, smallint), ph.save_purchase(jsonb), ph.save_purchase_return(jsonb) to authenticated;
