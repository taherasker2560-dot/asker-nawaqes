-- 202612250400_agza_vat_inside
-- المطلوب: «ضريبة القيمة المضافة» في فاتورة الشرا كانت بتزيد فوق السعر بعد الخصم، وفي فارما فلاي (من النسخة اللي شغالة دلوقتي) الضريبة جوه السعر:
--   السعر بعد الخصم = التكلفة + الضريبة، فإجمالي الفاتورة مابيزيدش بيها. الشاشة (purchases.js) بتبعت التكلفة من غير ضريبتها، والدفتر زي ما هو:
--   تكلفة السطر من غير الضريبة، والضريبة جنبه وجوه فرق الفاتورة (header_adjust)، زي الفواتير المنقولة من فارما فلاي بالظبط.
--   1) ph.purchase_item: خصم آخر شرا لصنف عليه ضريبة = الخصم على الورقة (من التكلفة + الضريبة)، وكان بيطلع أكبر لأن التكلفة من غير الضريبة.
--   2) «−» (إشعار) على سطر عليه ضريبة: السطر بيرجع للمورد بضريبته، وكانت بتفضل على حسابنا.
--   3) ضريبة الفاتورة = مجموع ضريبة السطور وكل سطر بالقرش، فالسطور + الضريبة = الإجمالي من غير قرش فرق.
--   4) البونص عليه ضريبة كمان زي فارما فلاي: ضريبة السطر = ضريبة العلبة × (العلب + البونص). ضريبة العلب جوه السعر، وضريبة البونص بتزيد على الإجمالي.
--   (الجديد بس: الفواتير اللي اتحفظت قبل كده زي ما هي.)
-- الرجوع: ph.purchase_item_core من 202612170200 أو أحدث ملف قبل ده فيه الدالة، وph.save_purchase_core وph.write_purchase_vat كذلك (create or replace بنفس نصها القديم).

CREATE OR REPLACE FUNCTION ph.purchase_item_core(q text, p_supplier integer DEFAULT NULL::integer, p_location smallint DEFAULT NULL::smallint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
                                       -- الخصم على الورقة: السعر بعده = التكلفة + ضريبتها (الضريبة جوه السعر)
                                       'disc', least(100, greatest(0, round(100 * (1 - (l.cost_total + coalesce(round(lv.tax * l.packs, 2), 0))
                                                                                       / (l.packs * l.public_price)), 4))))
             from ph.purchase_invoice_lines l
             left join ph.purchase_line_vat lv on lv.line_id = l.id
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
$function$
;

CREATE OR REPLACE FUNCTION ph.save_purchase_core(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  v_parts numeric;
  v_bonus numeric;
  v_d1    numeric;
  v_d2    numeric;
  v_price numeric;
  v_exp   date;
  v_cost  numeric;
  v_back  boolean;
  v_free  boolean;
  v_lid   bigint;
  v_lids  bigint[] := '{}';
  v_ltax  numeric[] := '{}';   -- ضريبة السطر اللي بيرجع بإشعار (بترجع معاه)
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
  select * into v_old from ph.purchase_invoices where supplier_id = v_sup.id and supplier_doc_no = v_doc order by id desc limit 1;
  -- زي فارما فلاي (2026-12-17): الشاشة سألت «هل تريد استخدام هذا الرقم لفاتورة اخرى؟» واتقال نعم (dup_ok) = نفس الرقم مسموح
  if found and not coalesce((p ->> 'dup_ok')::boolean, false) then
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
    v_free := it.pass_through or not it.track_stock;   -- «بالقيمة» (2026-12-17): مالوش تشغيلة ولا صلاحية ولا حركة مخزون (ph.post_purchase_invoice)
    v_packs := coalesce((l ->> 'packs')::numeric, 0);
    -- «أجزاء» زي فارما فلاي (PurchaseItems.units): العلب صحيحة + الأجزاء، والكمية بالعلبة بالظبط (جزء من 3 = 0.333333)
    begin
      v_parts := coalesce(nullif(l ->> 'units', '')::numeric, 0);
    exception when others then
      raise exception 'الأجزاء في % رقم بس', it.name_en;
    end;
    if v_parts <> 0 then
      if v_parts < 0 or v_parts <> trunc(v_parts) then raise exception 'الأجزاء في % عدد صحيح', it.name_en; end if;
      if it.pack_parts <= 1 then raise exception '% العلبة منه جزء واحد: اكتب الكمية علب من غير أجزاء', it.name_en; end if;
      if v_packs < 0 or v_packs <> trunc(v_packs) then raise exception 'الكمية مع الأجزاء علب صحيحة في %', it.name_en; end if;
      v_packs := round(v_packs + v_parts / it.pack_parts, 6);
    elsif v_packs <> round(v_packs, 2) then
      raise exception 'كمية غلط في %', it.name_en;
    end if;    v_bonus := coalesce((l ->> 'bonus')::numeric, 0);
    v_d1 := coalesce((l ->> 'disc')::numeric, 0);
    v_d2 := coalesce((l ->> 'disc2')::numeric, 0);
    v_back := coalesce((l ->> 'returned')::boolean, false);
    if v_free and v_back then
      raise exception '% بالقيمة (مالوش مخزون): مايرجعش بـ«−» على الفاتورة، اعمله اشعار مرتجع مشتريات', it.name_en;
    end if;
    if v_packs <= 0 then raise exception 'كمية غلط في %', it.name_en; end if;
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

    v_exp := case when v_free then null else (l ->> 'expiry')::date end;   -- «بالقيمة»: مالوش صلاحية
    if v_exp is not null and v_exp < date_trunc('month', current_date)::date and not v_back then
      raise exception 'صلاحية % (%) فاتت', it.name_en, to_char(v_exp, 'MM/YYYY');
    end if;
    if v_exp is null and not v_free and coalesce(ph.item_has_expiry(it.id), false) then
      raise exception '% له تاريخ صلاحية: اكتبه', it.name_en;
    end if;

    v_cost := round(v_packs * v_price * (1 - v_d1 / 100) * (1 - v_d2 / 100), 2);
    insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, expiry)
    values (v_inv.id, it.id, v_packs, v_bonus, v_price, v_cost, v_exp)
    returning id into v_lid;
    if v_back then
      v_lids := v_lids || v_lid;
      begin
        v_ltax := v_ltax || round(coalesce(nullif(l ->> 'tax', '')::numeric, 0) * (v_packs + v_bonus), 2);
      exception when others then
        raise exception 'ضريبة % رقم بس', it.name_en;
      end;
    end if;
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
    select v_ret, pl.batch_id, (pl.packs + pl.bonus_packs) * it2.pack_parts, pl.cost_total + v_ltax[array_position(v_lids, pl.id)]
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
end $function$
;

CREATE OR REPLACE FUNCTION ph.write_purchase_vat(p_id bigint, p jsonb, p_after bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_new   bigint[];
  v_i     integer := 0;
  l       jsonb;
  v_lid   bigint;
  v_tax   numeric;
  v_pct   numeric;
  v_price numeric;
  v_name  text;
  v_vat   numeric;
  v_base  numeric;
  v_one   boolean;
  v_onev  numeric;
  v_total numeric;
begin
  select coalesce(array_agg(x.id order by x.id), '{}') into v_new
  from ph.purchase_invoice_lines x where x.invoice_id = p_id and x.id > coalesce(p_after, 0);
  for l in select value from jsonb_array_elements(coalesce(p -> 'lines', '[]'::jsonb)) loop
    v_lid := nullif(l ->> 'line_id', '')::bigint;
    if v_lid is null or p_after is null then
      v_i := v_i + 1;
      if v_i > cardinality(v_new) then raise exception 'سطور الفاتورة مش مظبوطة مع الضريبة: احفظ تاني'; end if;
      v_lid := v_new[v_i];
    end if;
    if not (l ? 'tax') then continue; end if;
    select x.public_price, i.name_en into v_price, v_name
    from ph.purchase_invoice_lines x join ph.items i on i.id = x.item_id where x.id = v_lid and x.invoice_id = p_id;
    if not found then continue; end if;          -- سطر اترجع بإشعار واتشال من الطلب: زي ما هو
    begin
      v_tax := round(coalesce(nullif(l ->> 'tax', '')::numeric, 0), 3);
      v_pct := round(coalesce(nullif(l ->> 'vat_pct', '')::numeric, 0), 2);
    exception when others then
      raise exception 'ضريبة % رقم بس', v_name;
    end;
    if v_tax < 0 or v_tax > v_price then raise exception 'ضريبة % غلط: من 0 لحد سعر العلبة (%)', v_name, v_price; end if;
    if v_pct < 0 or v_pct > 100 then raise exception 'نسبة ضريبة % من 0 لـ 100', v_name; end if;
    if v_tax = 0 then
      delete from ph.purchase_line_vat where line_id = v_lid;
    else
      insert into ph.purchase_line_vat (line_id, vat_pct, tax) values (v_lid, v_pct, v_tax)
      on conflict (line_id) do update set vat_pct = excluded.vat_pct, tax = excluded.tax;
    end if;
  end loop;
  if v_i <> cardinality(v_new) then raise exception 'سطور الفاتورة مش مظبوطة مع الضريبة: احفظ تاني'; end if;

  -- «ضريبة» الفاتورة = مجموع ضريبة السطور (ضريبة العلبة × العلب والبونص، كل سطر بالقرش)، و«1% ضريبة» على المجموع الأساسى (السطور)
  select coalesce(sum(round(lv.tax * (x.packs + x.bonus_packs), 2)), 0), coalesce(sum(x.cost_total), 0) into v_vat, v_base
  from ph.purchase_invoice_lines x left join ph.purchase_line_vat lv on lv.line_id = x.id
  where x.invoice_id = p_id;
  v_one := case when p ? 'one_pct' then coalesce((p ->> 'one_pct')::boolean, false)
                else coalesce((select pv.one_pct from ph.purchase_vat pv where pv.invoice_id = p_id), false) end;
  v_onev := case when v_one then round(v_base / 100, 2) else 0 end;
  if v_vat = 0 and not v_one then
    delete from ph.purchase_vat where invoice_id = p_id;
  else
    insert into ph.purchase_vat (invoice_id, vat_total, one_pct, one_pct_value) values (p_id, v_vat, v_one, v_onev)
    on conflict (invoice_id) do update set vat_total = excluded.vat_total, one_pct = excluded.one_pct, one_pct_value = excluded.one_pct_value;
  end if;
  select coalesce(i.total, 0) into v_total from ph.purchase_invoices i where i.id = p_id;
  return jsonb_build_object('vat_total', v_vat, 'one_pct', v_one, 'one_pct_value', v_onev, 'total_taxless', v_total - v_vat + v_onev);
end $function$
;
