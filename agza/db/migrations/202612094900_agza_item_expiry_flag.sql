-- 202612094900_agza_item_expiry_flag — أجزا (2026-12-09): «تطبيق تاريخ للصلاحية» في كارت الصنف زي فارما فلاي (ItemData Check1، Items.expiry).
--   ph.items.has_expiry: متعلّم = الصنف له صلاحية (الشرا بيطلبها)، مش متعلّم = من غير صلاحية، فاضي = زي الأول (من التشغيلات).
--   ph.item_has_expiry(): العلامة، ولو فاضية فمن التشغيلات. ph.purchase_item وph.adjust_item بيرجّعوها، وph.save_purchase بيطلب
--   الصلاحية على حسبها. النقل (ph.import_item_card) بياخد العلامة لكل الأصناف.
--   نفس الدوال من 202612092400 و202612093900 و202612094700 و202612091800، والفرق سطور الصلاحية بس.
-- الرجوع: الدوال الأربعة من ملفاتها تاني، drop function ph.item_has_expiry(bigint)،
--   alter table ph.items drop column has_expiry; alter table stage.items drop column has_expiry.
alter table ph.items add column has_expiry boolean;
comment on column ph.items.has_expiry is '«تطبيق تاريخ للصلاحية» (فارما فلاي Items.expiry): الشرا بيطلب الصلاحية لو متعلّم. فاضي = من التشغيلات';
alter table stage.items add column has_expiry boolean;

create function ph.item_has_expiry(p_item bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select i.has_expiry from ph.items i where i.id = p_item),
                  case when exists (select 1 from ph.batches b where b.item_id = p_item and b.expiry is not null) then true
                       when exists (select 1 from ph.batches b where b.item_id = p_item) then false end)
$$;
comment on function ph.item_has_expiry(bigint) is 'الصنف له صلاحية؟ علامة «تطبيق تاريخ للصلاحية»، ولو فاضية فمن التشغيلات (null = مش معروف)';
revoke all on function ph.item_has_expiry(bigint) from public, anon;
grant execute on function ph.item_has_expiry(bigint) to authenticated;

create or replace function ph.purchase_item(q text, p_supplier integer default null, p_location smallint default null) returns jsonb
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
    'supplier', (select s.name from ph.suppliers s where s.id = i.supplier_id),
    -- «له ارصدة ذات قيمة سالبة»: صلاحية (أي مخزن) رصيدها بالسالب
    'negative', exists (select 1 from ph.stock_balances sb where sb.item_id = i.id and sb.qty_units < 0),
    'onhand', coalesce((select o.units from ph.v_onhand o where o.item_id = i.id), 0),
    'has_expiry', ph.item_has_expiry(i.id),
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
    'batches', coalesce((
      select jsonb_agg(jsonb_build_object('batch_id', sb.batch_id, 'expiry', bt.expiry, 'qty', sb.qty_units) order by bt.expiry nulls last, bt.id)
      from ph.stock_balances sb
      join ph.batches bt on bt.id = sb.batch_id
      where sb.item_id = i.id and sb.location_id = (select loc.id from loc) and sb.qty_units > 0), '[]'::jsonb))
  from hit h
  join ph.items i on i.id = h.id
  where ph.has_role(array['owner', 'manager', 'pharmacist'])
$$;

create or replace function ph.adjust_item(q text, p_store integer default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  with hit as (
    select coalesce(
      (select b.item_id from ph.item_barcodes b where b.barcode = btrim(q)),
      (select i.id from ph.items i where btrim(q) ~ '^[0-9]{1,15}$' and i.id = btrim(q)::bigint)
    ) as id
  ), loc as (
    select coalesce((select l.id from ph.locations l where l.id = p_store),
                    (select l.id from ph.locations l where l.is_default_sale order by l.id limit 1)) as id
  )
  select jsonb_build_object(
    'id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'price', i.public_price, 'pack_parts', i.pack_parts,
    'active', i.active, 'track_stock', i.track_stock,
    'supplier', (select s.name from ph.suppliers s where s.id = i.supplier_id),
    'onhand', coalesce((select sum(sb.qty_units) from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = (select id from loc)), 0),
    'has_expiry', ph.item_has_expiry(i.id),
    'batches', coalesce((
      select jsonb_agg(jsonb_build_object('expiry', x.expiry, 'qty', x.qty) order by x.expiry nulls last)
      from (select to_char(bt.expiry, 'YYYY-MM') as expiry, sum(sb.qty_units) as qty
            from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
            where sb.item_id = i.id and sb.location_id = (select id from loc)
            group by 1 having sum(sb.qty_units) <> 0) x), '[]'::jsonb))
  from hit h
  join ph.items i on i.id = h.id
  where ph.has_role(array['owner', 'manager'])
$$;

create or replace function ph.save_purchase(p jsonb) returns jsonb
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
  -- «المخزن» زي فارما فلاي (PurchaseInvoices.StoreID): المخزن اللي اتختار في الشاشة، أو الافتراضي
  if (p ->> 'location_id') is not null then
    select id into v_loc from ph.locations where id = (p ->> 'location_id')::smallint;
    if v_loc is null then raise exception 'اختار المخزن'; end if;
  else
    select id into v_loc from ph.locations where is_default_sale order by id limit 1;
    if v_loc is null then raise exception 'مفيش مخزن افتراضي'; end if;
  end if;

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
    if v_exp is null and coalesce(ph.item_has_expiry(it.id), false) then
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

create or replace function ph.import_item_card() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.items i
  set rack = case when s.rack between 1 and 100000 then s.rack end,
      drawer = case when s.drawer between 1 and 100000 then s.drawer end,
      max_stock = least(100000, greatest(0, round(coalesce(s.max_stock, 0), 2))),
      order_size = least(100000, greatest(0, round(coalesce(s.order_size, 0), 2))),
      expiry_alert_months = case when s.expiry_alert_months between 1 and 60 then s.expiry_alert_months end,
      sale_blocked = s.sale_blocked,
      -- الاسم القديم لو مختلف عن الحالي بس (فارما فلاي ساعات بيكتبه زي الاسم)
      name_old = case when char_length(btrim(coalesce(s.name_old, ''))) between 2 and 250
                       and lower(btrim(s.name_old)) <> lower(i.name_en) then btrim(s.name_old) end
  from stage.items s
  where s.code = i.id
    and (coalesce(s.rack, 0) <> 0 or coalesce(s.drawer, 0) <> 0 or coalesce(s.max_stock, 0) <> 0 or coalesce(s.order_size, 0) <> 0
         or coalesce(s.expiry_alert_months, 0) <> 0 or s.sale_blocked or btrim(coalesce(s.name_old, '')) <> '');
  -- «تطبيق تاريخ للصلاحية» (Items.expiry) لكل الأصناف
  update ph.items i set has_expiry = s.has_expiry
  from stage.items s
  where s.code = i.id and s.has_expiry is not null and i.has_expiry is distinct from s.has_expiry;
  select jsonb_build_object('rack', (select count(*) from ph.items where rack is not null or drawer is not null),
                            'no_expiry', (select count(*) from ph.items where has_expiry = false),
                            'max_stock', (select count(*) from ph.items where max_stock > 0),
                            'order_size', (select count(*) from ph.items where order_size > 0),
                            'expiry_alert', (select count(*) from ph.items where expiry_alert_months is not null),
                            'sale_blocked', (select count(*) from ph.items where sale_blocked),
                            'name_old', (select count(*) from ph.items where name_old is not null)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('item_card', v_out) where id = v_run;
  return v_out;
end $$;

revoke all on function ph.import_item_card() from public, anon, authenticated;
