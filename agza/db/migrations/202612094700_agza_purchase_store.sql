-- 202612094700_agza_purchase_store — أجزا (2026-12-09): «المخزن» في «فواتير مشتريات» زي فارما فلاي.
--   فارما فلاي بيحط الفاتورة على مخزن (PurchaseInvoices.StoreID، مستعمل عندك لحد الشهر ده)، والنقل بياخده.
--   الشاشة عندنا كانت بتحط كل فاتورة على المخزن الافتراضي؛ دلوقتي ph.save_purchase بياخد location_id (من غيره = الافتراضي زي الأول).
--   نفس الدالة من 202612071700 بالظبط، والفرق سطور المخزن بس.
-- الرجوع: ph.save_purchase من 202612071700 تاني.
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
revoke all on function ph.save_purchase(jsonb) from public, anon;
grant execute on function ph.save_purchase(jsonb) to authenticated;
