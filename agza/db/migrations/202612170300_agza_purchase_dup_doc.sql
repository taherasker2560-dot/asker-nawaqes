-- 202612170300_agza_purchase_dup_doc — أجزا (2026-12-17): رقم فاتورة المورد المكرر زي فارما فلاي.
-- المطلوب (طلبه 2026-12-17: «زى فارما فلاى»): فاتورة شرا بنفس رقم فاتورة سابقة لنفس المورد. فارما فلاي بيقول «تم ادخال فاتورة سابقة
--   لها نفس هذا الرقم» وبعدها «هل تريد استخدام هذا الرقم لفاتورة اخرى؟»، ونعم = الفاتورة بتتحفظ بنفس الرقم. أجزا كانت بترفض.
-- إزاي:
--   - القيد unique (supplier_id, supplier_doc_no) على ph.purchase_invoices اتشال، ومكانه فهرس عادي للبحث بالرقم.
--   - ph.save_purchase_core وph.edit_purchase_core (نفس 202612170200): الرفض «اتسجلت قبل كده» فاضل، إلا لو الشاشة بعتت
--     dup_ok = true (اتسأل السؤال واتقال نعم). الحماية من الحفظ مرتين بسبب النت فاضلة بـ client_uuid زي ما هي.
--   - ph.import_history (نفس 202612071000): فواتير فارما فلاي اللي رقمها متكرر عند نفس المورد بتتنقل برقمها (كان بيتساب فاضي).
--     الصف «duplicate_supplier_doc» في ph.import_issues فاضل للمعلومة.
-- الرجوع: الدوال التلاتة من ملفاتهم (202612170200 للحفظ والتعديل، و202612071000 للنقل)، وdrop index ph.purchase_invoices_supplier_doc_idx،
--   والقيد يرجع بـ alter table ph.purchase_invoices add constraint purchase_invoices_supplier_id_supplier_doc_no_key unique (supplier_id, supplier_doc_no)
--   بعد ما الأرقام المتكررة تتساب فاضية (update ... set supplier_doc_no = null للأحدث في كل تكرار).

alter table ph.purchase_invoices drop constraint if exists purchase_invoices_supplier_id_supplier_doc_no_key;
create index if not exists purchase_invoices_supplier_doc_idx on ph.purchase_invoices (supplier_id, supplier_doc_no) where supplier_doc_no is not null;

-- -----------------------------------------------------------------------------------------------------
-- 1) الحفظ: نفس 202612170200، والرقم المتكرر بيعدّي لو dup_ok
create or replace function ph.save_purchase_core(p jsonb) returns jsonb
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

-- -----------------------------------------------------------------------------------------------------
-- 2) التعديل: نفس 202612170200، والرقم المتكرر بيعدّي لو dup_ok
create or replace function ph.edit_purchase_core(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id      bigint := (p ->> 'purchase_id')::bigint;
  v_uuid    uuid := (p ->> 'client_uuid')::uuid;
  v_doc     text := nullif(btrim(coalesce(p ->> 'supplier_doc_no', '')), '');
  v_inv     ph.purchase_invoices;
  v_sup     ph.suppliers;
  e         ph.purchase_edits;
  ol        ph.purchase_invoice_lines;
  it        ph.items;
  l         jsonb;
  v_date    date;
  v_note    text;
  v_block   text;
  v_settled boolean;
  v_allow   boolean;
  v_back    bigint[];
  v_keep    bigint[] := '{}';
  v_items   bigint[] := '{}';
  v_before  jsonb;
  v_changes jsonb := '[]'::jsonb;
  v_day     date;          -- يوم حركة الشرا الأصلية في المخزون
  v_lday    date;          -- يوم الفاتورة في حساب المورد
  v_lid     bigint;
  v_packs   numeric;
  v_parts   numeric;
  v_bonus   numeric;
  v_d1      numeric;
  v_d2      numeric;
  v_price   numeric;
  v_exp     date;
  v_cost    numeric;
  v_u0      numeric;
  v_u1      numeric;
  v_bal     numeric;
  v_batch   bigint;
  v_free    boolean;        -- «بالقيمة»: سطر من غير تشغيلة ولا حركة مخزون
  v_sum     numeric := 0;
  v_net     numeric;
  v_lines   boolean := false;  -- سطر اتضاف أو اتعدّل أو اتمسح
  v_oday    date;
  v_nday    date;
  v_pitems  bigint[];
  v_from    date;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  -- نفس التعديل اتبعت قبل كده (النت قطع بعد ما اتسجل): رجّع اللي اتسجل
  select * into e from ph.purchase_edits where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('purchase_id', e.purchase_id, 'no', (select x.no from ph.purchase_invoices x where x.id = e.purchase_id),
                              'total', e.new_total, 'old_total', e.old_total, 'changes', jsonb_array_length(e.changes), 'repeat', true);
  end if;

  select * into v_inv from ph.purchase_invoices where id = v_id for update;
  v_block := ph.purchase_edit_block(v_id);
  if v_block is not null then raise exception '%', v_block using errcode = '42501'; end if;
  v_before := ph.purchase_edit_load(v_id);
  v_settled := exists (select 1 from ph.settled_purchases x where x.doc_type = 'purchase' and x.doc_id = v_id);
  select coalesce(array_agg(distinct rl.batch_id), '{}') into v_back
  from ph.purchase_returns r join ph.purchase_return_lines rl on rl.return_id = r.id where r.purchase_id = v_id;
  select coalesce(min(m.business_day), ph.business_day(v_inv.posted_at)) into v_day
  from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = v_id;
  select coalesce(min(g.business_day), v_day) into v_lday
  from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase' and g.doc_id = v_id;
  v_allow := coalesce((select s.allow_negative_stock from ph.settings s where s.id = 1), false);

  -- الرأس: المورد ورقم فاتورته وتاريخها والملاحظة (المخزن زي ما هو)
  select * into v_sup from ph.suppliers where id = coalesce((p ->> 'supplier_id')::integer, v_inv.supplier_id);
  if not found then raise exception 'اختار المورد'; end if;
  if v_sup.id <> v_inv.supplier_id then
    if not v_sup.active then raise exception 'المورد % موقوف', v_sup.name; end if;
    if v_settled or v_inv.paid_amount > 0 then
      raise exception 'الفاتورة اتسدد منها للمورد: موردها مايتغيرش (اعمل مرتجع، وفاتورة على المورد الصح)';
    end if;
    if cardinality(v_back) > 0 then raise exception 'على الفاتورة اشعار مرتجع للمورد: موردها مايتغيرش'; end if;
  end if;
  if v_doc is null then raise exception 'اكتب رقم فاتورة المورد'; end if;
  if char_length(v_doc) > 60 then raise exception 'رقم فاتورة المورد طويل: أقصاه 60 حرف'; end if;
  if not coalesce((p ->> 'dup_ok')::boolean, false)   -- «هل تريد استخدام هذا الرقم لفاتورة اخرى؟» نعم (2026-12-17)
     and exists (select 1 from ph.purchase_invoices x where x.supplier_id = v_sup.id and x.supplier_doc_no = v_doc and x.id <> v_id) then
    raise exception 'فاتورة المورد رقم % اتسجلت قبل كده على %', v_doc, v_sup.name using errcode = '23505';
  end if;
  v_date := coalesce((p ->> 'invoice_date')::date, v_inv.invoice_date);
  if v_date > current_date then raise exception 'تاريخ الفاتورة (%) بعد النهارده', v_date; end if;
  if (p ->> 'location_id') is not null and (p ->> 'location_id')::smallint is distinct from v_inv.location_id then
    raise exception 'مخزن الفاتورة مايتغيرش في التعديل: البضاعة اتحطت فيه، انقلها بـ«تحويل»';
  end if;
  v_note := case when p ? 'note' then nullif(btrim(coalesce(p ->> 'note', '')), '') else v_inv.note end;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'الفاتورة فاضية'; end if;

  perform set_config('ph.editing_purchase', v_id::text, true);
  perform set_config('ph.price_source', 'purchase', true);

  -- السطور
  for l in select * from jsonb_array_elements(p -> 'lines') loop
    v_lid := (l ->> 'line_id')::bigint;
    if v_lid is not null then
      select * into ol from ph.purchase_invoice_lines where id = v_lid and invoice_id = v_id;
      if not found then raise exception 'سطر مش من الفاتورة دي (%)', v_lid; end if;
      if v_lid = any (v_keep) then raise exception 'السطر % متكرر', v_lid; end if;
      v_keep := v_keep || v_lid;
      if ol.batch_id = any (v_back) then            -- رجع للمورد بإشعار: بيفضل زي ما هو
        v_sum := v_sum + ol.cost_total;
        continue;
      end if;
    end if;
    select * into it from ph.items where id = (l ->> 'item_id')::bigint;
    if not found then raise exception 'صنف مش موجود: %', l ->> 'item_id'; end if;
    if v_lid is not null and it.id <> ol.item_id then raise exception 'الصنف في السطر مايتغيرش: امسح السطر وضيف الصنف الصح'; end if;
    if v_lid is null and not it.active then
      raise exception '% ملغى: مايتشريش في فاتورة', it.name_en;
    end if;
    -- «بالقيمة» (2026-12-17): الصنف اللي مالوش مخزون (كود 1 «أصناف متنوعة») في سطر جديد، أو سطره القديم اللي اتحفظ من غير تشغيلة.
    -- سطره القديم اللي ليه تشغيلة بيفضل زي الأول (الفرق حركة على تشغيلته)
    v_free := (it.pass_through or not it.track_stock) and (v_lid is null or ol.batch_id is null);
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
    if v_packs <= 0 then raise exception 'كمية غلط في %', it.name_en; end if;
    if v_bonus < 0 or v_bonus <> round(v_bonus, 2) then raise exception 'بونص غلط في %', it.name_en; end if;
    if v_d1 not between 0 and 100 or v_d2 not between 0 and 100 then raise exception 'الخصم في % لازم من 0 لـ 100', it.name_en; end if;

    -- السعر: سعر السطر زي ما هو، أو سعر الكارت، أو السعر الجديد بـ I (بيتكتب في الكارت)
    v_price := (l ->> 'price')::numeric;
    if coalesce((l ->> 'set_price')::boolean, false) then
      if v_price is null or v_price <= 0 then raise exception 'سعر غلط في %', it.name_en; end if;
      if it.public_price is distinct from v_price then
        update ph.items set public_price = v_price where id = it.id;
        it.public_price := v_price;
      end if;
    elsif v_lid is not null and (v_price is null or v_price = ol.public_price) then
      v_price := ol.public_price;
    else
      if it.public_price is not null and v_price is not null and v_price <> it.public_price then
        raise exception 'سعر % في الكارت اتغيّر (% بدل %): راجع الفاتورة واحفظ تاني', it.name_en, it.public_price, v_price;
      end if;
      v_price := coalesce(it.public_price, v_price);
    end if;
    if v_price is null or v_price <= 0 then raise exception '% مالوش سعر بيع: دوس I واكتب سعره', it.name_en; end if;

    -- الصلاحية: بتتراجع لو اتغيّرت (السطر القديم بتاريخه زي ما هو)
    v_exp := case when v_free then null else (l ->> 'expiry')::date end;   -- «بالقيمة»: مالوش صلاحية
    if not v_free and (v_lid is null or v_exp is distinct from ol.expiry) then
      if v_exp is not null and v_exp < date_trunc('month', current_date)::date then
        raise exception 'صلاحية % (%) فاتت', it.name_en, to_char(v_exp, 'MM/YYYY');
      end if;
      if v_exp is null and coalesce(ph.item_has_expiry(it.id), false) then raise exception '% له تاريخ صلاحية: اكتبه', it.name_en; end if;
    end if;

    -- التكلفة زي الحفظ؛ والسطر اللي عدده وسعره وخصمه زي ما هم بياخد تكلفته المحفوظة بالقرش
    v_cost := round(v_packs * v_price * (1 - v_d1 / 100) * (1 - v_d2 / 100), 2);
    if v_lid is not null and v_packs = ol.packs and v_price = ol.public_price and v_d2 = 0 and ol.packs * ol.public_price > 0
       and v_d1 = round(100 * (1 - ol.cost_total / (ol.packs * ol.public_price)), 4) then
      v_cost := ol.cost_total;
    end if;
    v_u1 := round((v_packs + v_bonus) * it.pack_parts, 2);   -- الأجزاء: 0.333333 × 3 = جزء واحد

    if v_lid is null then
      if v_free then
        -- «بالقيمة»: السطر بقيمته بس، من غير تشغيلة ولا حركة
        insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, expiry)
        values (v_id, it.id, v_packs, v_bonus, v_price, v_cost, null)
        returning id into v_lid;
      else
        -- «اضافة صنف جديد»: تشغيلة وحركة دخول زي الترحيل
        insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
        values (it.id, v_exp, v_price, round(v_cost / v_u1, 4), 'purchase')
        returning id into v_batch;
        insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (v_day, it.id, v_batch, v_inv.location_id, v_u1, round(v_cost / v_u1, 4), 'purchase', v_id);
        insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, expiry, batch_id)
        values (v_id, it.id, v_packs, v_bonus, v_price, v_cost, v_exp, v_batch)
        returning id into v_lid;
      end if;
      v_keep := v_keep || v_lid;
      if it.public_price is null or v_price > it.public_price then update ph.items set public_price = v_price where id = it.id; end if;
      v_changes := v_changes || jsonb_build_object('kind', 'add', 'item_id', it.id, 'name', it.name_en,
        'after', jsonb_build_object('packs', v_packs, 'bonus', v_bonus, 'price', v_price, 'cost', v_cost, 'expiry', v_exp));
      v_items := v_items || it.id;
      v_lines := true;
    elsif (v_packs, v_bonus, v_price, v_cost, v_exp) is distinct from (ol.packs, ol.bonus_packs, ol.public_price, ol.cost_total, ol.expiry) then
      -- «تعديل الصنف»: الفرق في المخزون على تشغيلة السطر، والتشغيلة بصلاحيتها وسعرها وتكلفتها الجديدة
      if ol.batch_id is null and not v_free then raise exception 'سطر % مالوش تشغيلة: مايتعدلش', it.name_en; end if;
      -- والسطر «بالقيمة» (من غير تشغيلة): قيمته بس، مفيش حركة مخزون
      if not v_free then
        select coalesce(sum(m.qty_units), 0) into v_u0
        from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = v_id and m.batch_id = ol.batch_id;
        if v_packs = ol.packs and v_bonus = ol.bonus_packs and v_u0 > 0 then v_u1 := v_u0; end if;   -- العدد زي ما هو: نفس الوحدات اللي دخلت
        if v_u1 < v_u0 and not v_allow then
          select coalesce(sum(b.qty_units), 0) into v_bal from ph.stock_balances b where b.batch_id = ol.batch_id and b.location_id = v_inv.location_id;
          if v_bal < v_u0 - v_u1 then
            raise exception 'من % اتباع أو اتنقل جزء: الموجود من السطر ده % علبة، والتعديل بينقّص %. قلّل على قد الموجود', it.name_en,
              trim_scale(round(v_bal / greatest(it.pack_parts, 1), 2)), trim_scale(round((v_u0 - v_u1) / greatest(it.pack_parts, 1), 2));
          end if;
        end if;
        if v_u1 <> v_u0 then
          insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
          values (v_day, it.id, ol.batch_id, v_inv.location_id, v_u1 - v_u0, round(v_cost / v_u1, 4), 'purchase', v_id);
        end if;
        update ph.batches set expiry = v_exp, public_price = v_price, unit_cost = round(v_cost / v_u1, 4)
         where id = ol.batch_id and (expiry, public_price, unit_cost) is distinct from (v_exp, v_price, round(v_cost / v_u1, 4));
      end if;
      update ph.purchase_invoice_lines set packs = v_packs, bonus_packs = v_bonus, public_price = v_price, cost_total = v_cost, expiry = v_exp
       where id = ol.id;
      if v_price <> ol.public_price and v_price > coalesce(it.public_price, 0) then
        update ph.items set public_price = v_price where id = it.id;   -- السعر الرسمي بيزيد بس، زي الترحيل
      end if;
      v_changes := v_changes || jsonb_build_object('kind', 'edit', 'item_id', it.id, 'name', it.name_en,
        'before', jsonb_build_object('packs', ol.packs, 'bonus', ol.bonus_packs, 'price', ol.public_price, 'cost', ol.cost_total, 'expiry', ol.expiry),
        'after', jsonb_build_object('packs', v_packs, 'bonus', v_bonus, 'price', v_price, 'cost', v_cost, 'expiry', v_exp));
      v_items := v_items || it.id;
      v_lines := true;
    end if;
    v_sum := v_sum + v_cost;
  end loop;

  -- «حذف الصنف»: السطر القديم اللي مش في السطور. حركته بتطلع، والسطر بيتشال (السجل فيه قبل التعديل)
  for ol in select * from ph.purchase_invoice_lines x where x.invoice_id = v_id and not (x.id = any (v_keep)) order by x.id loop
    if ol.batch_id = any (v_back) then v_sum := v_sum + ol.cost_total; continue; end if;
    select * into it from ph.items where id = ol.item_id;
    select coalesce(sum(m.qty_units), 0) into v_u0
    from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = v_id and m.batch_id = ol.batch_id;
    if not v_allow then
      select coalesce(sum(b.qty_units), 0) into v_bal from ph.stock_balances b where b.batch_id = ol.batch_id and b.location_id = v_inv.location_id;
      if v_bal < v_u0 then
        raise exception 'من % اتباع أو اتنقل جزء (الموجود % علبة من %): السطر مايتمسحش، قلّل كميته على قد الموجود', it.name_en,
          trim_scale(round(v_bal / greatest(it.pack_parts, 1), 2)), trim_scale(round(v_u0 / greatest(it.pack_parts, 1), 2));
      end if;
    end if;
    if v_u0 <> 0 then
      insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (v_day, ol.item_id, ol.batch_id, v_inv.location_id, -v_u0, (select b.unit_cost from ph.batches b where b.id = ol.batch_id), 'purchase', v_id);
    end if;
    delete from ph.purchase_invoice_lines where id = ol.id;
    v_changes := v_changes || jsonb_build_object('kind', 'delete', 'item_id', ol.item_id, 'name', it.name_en,
      'before', jsonb_build_object('packs', ol.packs, 'bonus', ol.bonus_packs, 'price', ol.public_price, 'cost', ol.cost_total, 'expiry', ol.expiry));
    v_items := v_items || ol.item_id;
    v_lines := true;
  end loop;
  if not exists (select 1 from ph.purchase_invoice_lines x where x.invoice_id = v_id) then raise exception 'الفاتورة فاضية'; end if;

  -- «اجمالي قيمة الفاتورة»: الفرق عن السطور على الفاتورة كلها، زي الحفظ
  v_net := coalesce(round((p ->> 'net_total')::numeric, 2), v_sum + v_inv.header_adjust);
  if v_net < 0 then raise exception 'إجمالي الفاتورة بالسالب'; end if;
  if v_inv.paid_amount > v_net then raise exception 'المدفوع (%) أكتر من الفاتورة (%)', v_inv.paid_amount, v_net; end if;
  if v_doc is distinct from v_inv.supplier_doc_no then
    v_changes := v_changes || jsonb_build_object('kind', 'doc', 'before', v_inv.supplier_doc_no, 'after', v_doc);
  end if;
  if v_date <> v_inv.invoice_date then
    v_changes := v_changes || jsonb_build_object('kind', 'date', 'before', v_inv.invoice_date, 'after', v_date);
  end if;
  if v_sup.id <> v_inv.supplier_id then
    v_changes := v_changes || jsonb_build_object('kind', 'supplier', 'before', (select s.name from ph.suppliers s where s.id = v_inv.supplier_id), 'after', v_sup.name);
  end if;
  if v_note is distinct from v_inv.note then
    v_changes := v_changes || jsonb_build_object('kind', 'note', 'before', v_inv.note, 'after', v_note);
  end if;
  if v_net <> v_inv.total then
    v_changes := v_changes || jsonb_build_object('kind', 'total', 'before', v_inv.total, 'after', v_net);
  end if;
  if jsonb_array_length(v_changes) = 0 then
    perform set_config('ph.editing_purchase', '', true);
    return jsonb_build_object('purchase_id', v_id, 'no', v_inv.no, 'total', v_inv.total, 'old_total', v_inv.total, 'changes', 0,
                              'unchanged', true, 'repeat', false);
  end if;

  update ph.purchase_invoices
     set supplier_id = v_sup.id, supplier_doc_no = v_doc, invoice_date = v_date, note = v_note,
         header_adjust = v_net - v_sum, total = v_net
   where id = v_id;

  -- حساب المورد: الفرق بس (والمورد اللي اتغيّر: الفاتورة بتطلع من حسابه وتدخل حساب الجديد)، بيوم الفاتورة في الحساب
  if v_sup.id <> v_inv.supplier_id then
    if v_inv.total <> 0 then
      insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
      values (v_lday, 'supplier', v_inv.supplier_id, -v_inv.total, 'purchase', v_id, 'تعديل فاتورة مشتريات: المورد اتغيّر');
    end if;
    if v_net <> 0 then
      insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
      values (v_lday, 'supplier', v_sup.id, v_net, 'purchase', v_id, 'تعديل فاتورة مشتريات');
    end if;
  elsif v_net <> v_inv.total then
    insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
    values (v_lday, 'supplier', v_sup.id, v_net - v_inv.total, 'purchase', v_id, 'تعديل فاتورة مشتريات');
  end if;

  -- قانون التكلفة: نقط الفاتورة دي تتكتب تاني (اليوم = تاريخ الفاتورة، إلا لو بعد يوم ترحيلها)، وتكلفة البيع من يومها تتحسب تاني
  if v_lines or v_date <> v_inv.invoice_date then
    select min(c.day), coalesce(array_agg(distinct c.item_id), '{}') into v_oday, v_pitems from ph.item_cost_points c where c.purchase_id = v_id;
    delete from ph.item_cost_points where purchase_id = v_id;
    v_nday := least(v_date, ph.business_day(v_inv.posted_at));
    insert into ph.item_cost_points (item_id, day, unit_cost, purchase_id)
    select x.item_id, v_nday, round(x.cost_total / (x.packs * greatest(i.pack_parts, 1)), 4), v_id
    from ph.purchase_invoice_lines x join ph.items i on i.id = x.item_id
    where x.invoice_id = v_id and x.cost_total > 0 and not coalesce(x.batch_id = any (v_back), false)
      and not (i.pass_through or not i.track_stock)   -- «بالقيمة»: مش شرا صنف
    order by x.id;
    -- الصنف pass_through (كود 1): تكلفة بيعه سعره (ph.sale_line_law_cost) مش من الفاتورة، فمابتتحسبش تاني
    v_items := array(select distinct t.u from unnest(v_items || v_pitems
                       || array(select x.item_id from ph.purchase_invoice_lines x where x.invoice_id = v_id)) as t(u)
                     join ph.items i on i.id = t.u where not i.pass_through);
    v_from := least(coalesce(v_oday, v_nday), v_nday);
    delete from ph.sale_line_costs c using ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
     where c.sale_line_id = sl.id and sl.item_id = any (v_items) and s.business_day >= v_from;
    insert into ph.sale_line_costs (sale_line_id, law_cost)
    select sl.id, x.unit_cost
    from ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
    cross join lateral (select c.unit_cost from ph.item_cost_points c where c.item_id = sl.item_id and c.day <= s.business_day
                        order by c.day desc, c.id desc limit 1) x
    where sl.item_id = any (v_items) and s.business_day >= v_from;
    delete from ph.sales_day_cost where business_day >= v_from;   -- تكلفة الأيام المحفوظة تتحسب تاني
  end if;

  insert into ph.purchase_edits (purchase_id, client_uuid, old_total, new_total, changes, before)
  values (v_id, v_uuid, v_inv.total, v_net, v_changes, v_before);
  perform set_config('ph.editing_purchase', '', true);
  return jsonb_build_object('purchase_id', v_id, 'no', v_inv.no, 'code', v_doc, 'total', v_net, 'old_total', v_inv.total,
                            'lines_total', v_sum, 'changes', jsonb_array_length(v_changes), 'repeat', false);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- 3) النقل من فارما فلاي: نفس 202612071000، والرقم المتكرر بيتنقل برقمه
create or replace function ph.import_history(p_source text default null, p_cutover timestamptz default now()) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run     bigint;
  v_branch  smallint;
  v_tz      text;
  v_start   smallint;
  v_adj     bigint;
  v_summary jsonb;
  v_ledger  boolean := exists (select 1 from stage.stock_ledger);
begin
  -- ---------------------------------------------------------------- شروط
  if exists (select 1 from ph.items) or exists (select 1 from ph.stock_moves) or exists (select 1 from ph.party_ledger)
     or exists (select 1 from ph.sales) then
    raise exception 'القاعدة فيها داتا: النقل بيتعمل على قاعدة فاضية بس (drop schema ph cascade وابدأ من الأول)';
  end if;
  if (select count(*) from ph.branches) <> 1 then raise exception 'النقل محتاج فرع واحد متسجل'; end if;
  if not exists (select 1 from ph.payment_methods where code = 'cash') then raise exception 'سجّل طرق الدفع الأول'; end if;
  select id into v_branch from ph.branches;
  select time_zone, day_starts_at into v_tz, v_start from ph.settings where id = 1;
  if v_tz is null then raise exception 'سجّل إعدادات الصيدلية الأول'; end if;

  insert into ph.import_runs (source) values (p_source) returning id into v_run;
  update ph.settings set import_mode = true where id = 1;
  perform set_config('ph.importing', 'on', true);
  -- الأرصدة بتتحسب مرة واحدة في الآخر: تريجرات تحديث الرصيد بتقف لحد آخر العملية (والقفل على الدفاتر شغال زي ما هو)
  alter table ph.stock_moves disable trigger stock_moves_apply;
  alter table ph.party_ledger disable trigger party_ledger_apply;

  -- ---------------------------------------------------------------- 1) البيانات الأساسية
  insert into ph.categories (code, name_ar)
  select distinct 'pf_' || substr(md5(btrim(category)), 1, 12), left(btrim(category), 80)
  from stage.items where char_length(btrim(coalesce(category, ''))) >= 2;

  insert into ph.manufacturers (name)
  select distinct left(btrim(manufacturer), 120) from stage.items where char_length(btrim(coalesce(manufacturer, ''))) >= 2;

  insert into ph.generics (gkey, ingredients)
  select distinct left(gkey, 200), left(gkey, 400) from stage.items where char_length(coalesce(gkey, '')) >= 2;

  insert into ph.suppliers (name, kind, phone, legacy_id)
  select case when count(*) over (partition by btrim(s.name)) > 1 then left(btrim(s.name), 60) || ' (' || s.code || ')'
              else left(btrim(s.name), 80) end,
         s.kind, ph.norm_phone(s.phone), s.code
  from stage.suppliers s;

  insert into ph.locations (branch_id, name, kind, supplier_id, counts_as_stock, is_default_sale, legacy_id)
  select v_branch,
         case when count(*) over (partition by btrim(l.name)) > 1 then left(btrim(l.name), 60) || ' (' || l.code || ')'
              else left(btrim(l.name), 80) end,
         case when l.kind = 'waiting' and s.id is null then 'main' else l.kind end, s.id, l.counts_as_stock, l.is_default_sale, l.code
  from stage.locations l left join ph.suppliers s on s.legacy_id = l.supplier_code;

  insert into ph.items (id, name_en, name_ar, pack_parts, public_price, category_id, manufacturer_id, gkey,
                        needs_rx, is_controlled, is_fridge, active, track_stock)
  select i.code,
         case when char_length(btrim(i.name_en)) >= 2 then left(btrim(i.name_en), 250) else 'ITEM ' || i.code end,
         left(nullif(btrim(i.name_ar), ''), 250),
         greatest(1, least(coalesce(i.pack_parts, 1), 10000)),
         case when i.public_price > 0 then round(i.public_price, 2) end,
         c.id, m.id, case when char_length(coalesce(i.gkey, '')) >= 2 then left(i.gkey, 200) end,
         i.needs_rx, i.is_controlled, i.is_fridge, i.active, i.track_stock
  from stage.items i
  left join ph.categories c on c.code = 'pf_' || substr(md5(btrim(i.category)), 1, 12)
  left join ph.manufacturers m on m.name = left(btrim(i.manufacturer), 120);
  -- الأصناف الجديدة بعد النقل تبدأ بعد أكبر رقم
  perform setval(pg_get_serial_sequence('ph.items', 'id'), greatest(1000000, (select max(id) + 1 from ph.items)), false);

  -- الباركود: بتاع الشركة + ستيكر فارمافلاي (100000 + رقم الصنف)، عشان الستيكرات اللي على العلب تفضل شغالة
  with codes as (
    select distinct btrim(b) as barcode, i.code as item_id, 1 as pri from stage.items i, unnest(i.barcodes) b
    union
    select (100000 + i.code)::text, i.code, 2 from stage.items i
  ), ranked as (
    select c.*, count(*) over (partition by barcode) as n_items,
           row_number() over (partition by barcode order by pri, item_id) as rn
    from codes c where barcode ~ '^[0-9A-Za-z-]{4,40}$'
  ), ins as (
    insert into ph.item_barcodes (barcode, item_id) select barcode, item_id from ranked where rn = 1 returning 1
  )
  insert into ph.import_issues (run_id, kind, item_id, ref, detail)
  select v_run, 'duplicate_barcode', item_id, barcode, jsonb_build_object('items', n_items) from ranked where rn = 1 and n_items > 1;

  -- العملاء: أول رقم سليم هو الأساسي، والباقي «أرقام تانية». الرقم المكرر بيروح لأول عميل بس
  with c as (
    select s.*, array(select p from (select ph.norm_phone(x) as p, o from unnest(s.phones) with ordinality u(x, o)) q
                      where p is not null order by o) as ok
    from stage.customers s
  ), r as (
    select c.*, c.ok[1] as p1, row_number() over (partition by c.ok[1] order by c.created_at nulls last, c.code) as rn from c
  ), ins as (
    insert into ph.customers (name, phone, other_phones, area, address, credit_limit, source, legacy_id, created_at)
    select left(coalesce(nullif(btrim(name), ''), 'عميل ' || code), 80),
           case when rn = 1 then p1 end,
           case when rn = 1 then coalesce(ok[2:], '{}') else ok end,
           left(area, 80), left(address, 300), greatest(0, coalesce(credit_limit, 0)), 'import', code,
           coalesce(created_at at time zone v_tz, now())
    from r returning 1
  )
  insert into ph.import_issues (run_id, kind, party, ref)
  select v_run, 'duplicate_phone', code, p1 from r where rn > 1 and p1 is not null;

  -- ---------------------------------------------------------------- 2) التشغيلات
  insert into ph.batches (item_id, expiry, public_price, unit_cost, source, legacy_key)
  select b.item_code, b.expiry, case when b.public_price > 0 then round(b.public_price, 2) end,
         case when b.unit_cost >= 0 then round(b.unit_cost, 4) end, 'import', b.batch_key
  from stage.batches b join ph.items i on i.id = b.item_code;
  -- سطر شرا من غير تشغيلة معروفة = تشغيلة جديدة للسطر
  insert into ph.batches (item_id, expiry, public_price, unit_cost, source, legacy_key)
  select l.item_code, l.expiry,
         case when coalesce(nullif(l.public_price, 0), i.public_price) > 0 then round(coalesce(nullif(l.public_price, 0), i.public_price), 2) end,
         case when l.packs + l.bonus_packs > 0 and l.cost_total >= 0
              then round(l.cost_total / ((l.packs + l.bonus_packs) * i.pack_parts), 4) end,
         'import', 'P:' || l.doc_key || '#' || l.line_no
  from stage.purchase_lines l
  join stage.purchases p on p.doc_key = l.doc_key and not p.is_return
  join ph.items i on i.id = l.item_code
  where not exists (select 1 from ph.batches b where b.legacy_key = l.batch_key and b.item_id = l.item_code);
  -- البيع والتسويات والمرتجعات اللي تشغيلتها مش معروفة: تشغيلة «من غير تشغيلة» لكل صنف
  insert into ph.batches (item_id, public_price, unit_cost, source, legacy_key)
  select i.id, i.public_price,
         (select b.unit_cost from ph.batches b where b.item_id = i.id and b.unit_cost is not null order by b.id desc limit 1),
         'unbatched', 'U:' || i.id
  from ph.items i
  where i.id in (
    select x.item_code from (
      select item_code, batch_key from stage.sale_lines
      union all select item_code, batch_key from stage.adjustments
      union all select item_code, batch_key from stage.current_stock
      union all select item_code, batch_key from stage.stock_ledger
      union all select l.item_code, l.batch_key from stage.purchase_lines l join stage.purchases p on p.doc_key = l.doc_key and p.is_return
    ) x
    where not exists (select 1 from ph.batches b where b.legacy_key = x.batch_key and b.item_id = x.item_code));

  -- ---------------------------------------------------------------- 3) فواتير الشرا والمرتجع للمورد
  -- الإجمالي = إجمالي فارما فلاي (stage.purchases.amount = AmountAdjustment)، والفرق عن مجموع السطور في header_adjust:
  -- سطور القيمة من غير صنف (أصناف متنوعة) والخصم والإضافات على الفاتورة كلها. amount فاضي = مجموع السطور.
  create temp table t_pur on commit drop as
  select nextval(pg_get_serial_sequence(case when p.is_return then 'ph.purchase_returns' else 'ph.purchase_invoices' end, 'id')) as id,
         p.*, (p.at at time zone v_tz) as ts, (p.at - make_interval(hours => v_start))::date as bday, s.id as supplier_id, l.id as location_id
  from stage.purchases p
  join ph.suppliers s on s.legacy_id = p.supplier_code
  join ph.locations l on l.legacy_id = p.location_code;

  -- تنبيه: رقم الفاتورة ورقم المرتجع من عدّادين مختلفين، فـ doc_id لوحده مش كفاية: دايمًا معاه is_return
  create temp table t_pl on commit drop as
  select p.id as doc_id, p.is_return, p.ts, p.bday, p.location_id, p.supplier_id, l.doc_key, l.line_no, l.item_code,
         l.packs, greatest(l.bonus_packs, 0) as bonus_packs, l.cost_total, l.expiry, i.pack_parts,
         coalesce(b1.id, case when p.is_return then bu.id else bp.id end) as batch_id,
         coalesce(nullif(l.public_price, 0), coalesce(b1.public_price, bp.public_price), i.public_price) as price
  from stage.purchase_lines l
  join pg_temp.t_pur p on p.doc_key = l.doc_key
  join ph.items i on i.id = l.item_code
  left join ph.batches b1 on b1.legacy_key = l.batch_key and b1.item_id = l.item_code
  left join ph.batches bp on bp.legacy_key = 'P:' || l.doc_key || '#' || l.line_no
  left join ph.batches bu on bu.legacy_key = 'U:' || l.item_code
  where l.packs > 0 and l.cost_total >= 0 and (p.is_return or coalesce(nullif(l.public_price, 0), b1.public_price, bp.public_price, i.public_price) > 0);

  insert into ph.purchase_invoices (id, no, supplier_id, supplier_doc_no, invoice_date, location_id, status, total, paid_amount,
                                    created_at, posted_at, source, legacy_no, header_adjust)
  overriding system value
  select p.id,
         'PI-' || extract(year from p.bday)::int || '-' || lpad((row_number() over (partition by extract(year from p.bday) order by p.ts, p.doc_key))::text, 6, '0'),
         p.supplier_id,
         nullif(btrim(p.supplier_doc_no), ''),   -- الرقم المتكرر بيتنقل زي ما هو زي فارما فلاي (2026-12-17؛ كان بيتساب فاضي)
         p.bday, p.location_id, 'posted', coalesce(round(p.amount, 2), t.total, 0), greatest(0, least(p.paid, coalesce(round(p.amount, 2), t.total, 0))),
         p.ts, p.ts, 'pharmafly', coalesce(p.legacy_no, p.doc_key), coalesce(round(p.amount, 2), t.total, 0) - coalesce(t.total, 0)
  from pg_temp.t_pur p
  left join (select doc_id, sum(round(cost_total, 2)) as total from pg_temp.t_pl where not is_return group by 1) t on t.doc_id = p.id
  where not p.is_return;
  insert into ph.import_issues (run_id, kind, party, ref)
  select v_run, 'duplicate_supplier_doc', s.name, p.supplier_doc_no
  from pg_temp.t_pur p join ph.suppliers s on s.id = p.supplier_id
  where not p.is_return and nullif(btrim(p.supplier_doc_no), '') is not null
  group by s.name, p.supplier_doc_no having count(*) > 1;

  insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, expiry, batch_id)
  select doc_id, item_code, packs, bonus_packs, round(price, 2), round(cost_total, 2), expiry, batch_id
  from pg_temp.t_pl where not is_return;
  insert into ph.stock_moves (at, business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
  select ts, bday, item_code, batch_id, location_id, (packs + bonus_packs) * pack_parts,
         round(cost_total / ((packs + bonus_packs) * pack_parts), 4), 'purchase', doc_id
  from pg_temp.t_pl where not is_return and not v_ledger;

  insert into ph.purchase_returns (id, no, supplier_id, location_id, reason, status, total, created_at, posted_at, source, legacy_no, header_adjust)
  overriding system value
  select p.id,
         'PR-' || extract(year from p.bday)::int || '-' || lpad((row_number() over (partition by extract(year from p.bday) order by p.ts, p.doc_key))::text, 6, '0'),
         p.supplier_id, p.location_id, 'other', 'posted', coalesce(round(p.amount, 2), t.total, 0), p.ts, p.ts, 'pharmafly', coalesce(p.legacy_no, p.doc_key),
         coalesce(round(p.amount, 2), t.total, 0) - coalesce(t.total, 0)
  from pg_temp.t_pur p
  left join (select doc_id, sum(round(cost_total, 2)) as total from pg_temp.t_pl where is_return group by 1) t on t.doc_id = p.id
  where p.is_return;
  insert into ph.purchase_return_lines (return_id, batch_id, qty_units, value)
  select doc_id, batch_id, sum(packs * pack_parts), round(sum(cost_total), 2) from pg_temp.t_pl where is_return group by doc_id, batch_id;
  insert into ph.stock_moves (at, business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
  select ts, bday, item_code, batch_id, location_id, -sum(packs * pack_parts), null, 'purchase_return', doc_id
  from pg_temp.t_pl where is_return and not v_ledger group by ts, bday, item_code, batch_id, location_id, doc_id;

  insert into ph.party_ledger (at, business_day, party_type, party_id, amount, doc_type, doc_id)
  select p.ts, p.bday, 'supplier', p.supplier_id, x.amount, x.doc_type, p.id
  from pg_temp.t_pur p
  join lateral (
    select i.total as amount, 'purchase' as doc_type from ph.purchase_invoices i where i.id = p.id and not p.is_return
    union all select -i.paid_amount, 'payment' from ph.purchase_invoices i where i.id = p.id and not p.is_return
    union all select -r.total, 'purchase_return' from ph.purchase_returns r where r.id = p.id and p.is_return
  ) x on x.amount <> 0;

  -- ---------------------------------------------------------------- 4) فواتير البيع والمرتجعات
  create temp table t_sale on commit drop as
  select nextval(pg_get_serial_sequence(case when s.kind = 'sale' then 'ph.sales' else 'ph.sale_returns' end, 'id')) as id,
         s.*, (s.at at time zone v_tz) as ts, (s.at - make_interval(hours => v_start))::date as bday, l.id as location_id, c.id as customer_id
  from stage.sales s
  join ph.locations l on l.legacy_id = s.location_code
  left join ph.customers c on c.legacy_id = s.customer_code;

  -- تنبيه: نفس الكلام هنا: doc_id دايمًا معاه kind
  create temp table t_sl on commit drop as
  select t.id as doc_id, t.kind, t.ts, t.bday, t.location_id, l.doc_key, l.line_no, l.item_code, l.qty_units,
         round(coalesce(l.unit_price, l.line_total / l.qty_units), 4) as unit_price, round(l.line_total, 2) as line_total,
         coalesce(b1.id, bu.id) as batch_id, coalesce(b1.unit_cost, bu.unit_cost) as unit_cost
  from stage.sale_lines l
  join pg_temp.t_sale t on t.doc_key = l.doc_key
  join ph.items i on i.id = l.item_code
  left join ph.batches b1 on b1.legacy_key = l.batch_key and b1.item_id = l.item_code
  left join ph.batches bu on bu.legacy_key = 'U:' || l.item_code
  where l.qty_units > 0 and l.line_total >= 0;

  -- إجمالي كل فاتورة مرة واحدة (رقم البيع ورقم المرتجع من عدّادين مختلفين: لازم النوع كمان)
  create temp table t_tot on commit drop as
  select doc_id, kind, sum(line_total) as st from pg_temp.t_sl group by doc_id, kind;
  -- cash = اللي اتدفع في البيع، أو اللي رجع كاش في المرتجع. من غير عميل = كله كاش
  create temp table t_head on commit drop as
  select x.*, x.st - x.d as tot,
         case when x.customer_id is null then x.st - x.d else least(greatest(x.paid, 0), x.st - x.d) end as cash
  from (select t.*, coalesce(tt.st, 0) as st, least(greatest(t.discount, 0), coalesce(tt.st, 0)) as d
        from pg_temp.t_sale t left join pg_temp.t_tot tt on tt.doc_id = t.id and tt.kind = t.kind) x;
  insert into ph.import_issues (run_id, kind, at, ref, detail)
  select v_run, 'credit_without_customer', ts, coalesce(legacy_no, doc_key), jsonb_build_object('total', tot, 'paid', paid)
  from pg_temp.t_head where kind = 'sale' and customer_id is null and paid < tot;

  insert into ph.sales (id, no, branch_id, location_id, at, business_day, customer_id, channel, status, subtotal, discount, total,
                        paid, on_credit, client_uuid, posted_at, source, legacy_no)
  overriding system value
  select id,
         'S-' || extract(year from bday)::int || '-' || lpad((row_number() over (partition by extract(year from bday) order by ts, doc_key))::text, 6, '0'),
         v_branch, location_id, ts, bday, customer_id, 'counter', 'posted', st, d, tot, cash, tot - cash,
         md5('pf-sale-' || doc_key)::uuid, ts, 'pharmafly', coalesce(legacy_no, doc_key)
  from pg_temp.t_head where kind = 'sale';
  insert into ph.sale_lines (sale_id, item_id, batch_id, qty_units, unit_price, line_total, unit_cost)
  select doc_id, item_code, batch_id, qty_units, unit_price, line_total, unit_cost from pg_temp.t_sl where kind = 'sale';
  insert into ph.sale_payments (sale_id, method, account_id, amount)
  select id, 'cash', null, cash from pg_temp.t_head where kind = 'sale' and cash > 0;

  insert into ph.sale_returns (id, no, sale_id, location_id, customer_id, refund, total, at, business_day, client_uuid, source, legacy_no)
  overriding system value
  select h.id,
         'SR-' || extract(year from h.bday)::int || '-' || lpad((row_number() over (partition by extract(year from h.bday) order by h.ts, h.doc_key))::text, 6, '0'),
         o.id, h.location_id, h.customer_id, case when h.customer_id is not null and h.tot - h.cash > 0 then 'credit' else 'cash' end,
         h.tot, h.ts, h.bday, md5('pf-return-' || h.doc_key)::uuid, 'pharmafly', coalesce(h.legacy_no, h.doc_key)
  from pg_temp.t_head h left join pg_temp.t_sale o on o.doc_key = h.ref_doc_key and o.kind = 'sale'
  where h.kind = 'return';
  insert into ph.sale_return_lines (return_id, item_id, batch_id, qty_units, value)
  select doc_id, item_code, batch_id, qty_units, line_total from pg_temp.t_sl where kind = 'return';

  -- الصنف اللي مالوش رصيد (track_stock = false) بيتباع من غير حركة مخزون، زي فارما فلاي
  insert into ph.stock_moves (at, business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
  select t.ts, t.bday, t.item_code, t.batch_id, t.location_id, case when t.kind = 'sale' then -t.qty_units else t.qty_units end, t.unit_cost,
         case when t.kind = 'sale' then 'sale' else 'sale_return' end, t.doc_id
  from pg_temp.t_sl t join ph.items i on i.id = t.item_code
  where i.track_stock and not v_ledger;

  -- دفتر الحركة من سلسلة أرصدة فارما فلاي (لو موجود): حركة كل سطر بيع وكل صف كارت ليه فاتورة مورد، على مستنده.
  -- الحركة اللي مستندها ماتنقلش (نادر) بتتعد في الملخص (ledger_orphans) وتسوية النقل في الآخر بتغطيها
  if v_ledger then
    insert into ph.stock_moves (at, business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
    select (g.at at time zone v_tz), (g.at - make_interval(hours => v_start))::date, g.item_code, coalesce(b1.id, bu.id), l.id, g.qty_units,
           coalesce(b1.unit_cost, bu.unit_cost),
           case when s.id is not null then case when s.kind = 'sale' then 'sale' else 'sale_return' end
                when p.is_return then 'purchase_return' else 'purchase' end,
           coalesce(s.id, p.id)
    from stage.stock_ledger g
    join ph.locations l on l.legacy_id = g.location_code
    join ph.items i on i.id = g.item_code
    left join pg_temp.t_sale s on s.doc_key = g.doc_key
    left join pg_temp.t_pur p on p.doc_key = g.doc_key
    left join ph.batches b1 on b1.legacy_key = g.batch_key and b1.item_id = g.item_code
    left join ph.batches bu on bu.legacy_key = 'U:' || g.item_code
    where coalesce(s.id, p.id) is not null;
  end if;
  insert into ph.party_ledger (at, business_day, party_type, party_id, amount, doc_type, doc_id)
  select ts, bday, 'customer', customer_id, case when kind = 'sale' then tot - cash else -(tot - cash) end,
         case when kind = 'sale' then 'sale' else 'sale_return' end, id
  from pg_temp.t_head where customer_id is not null and tot - cash > 0;

  -- ---------------------------------------------------------------- 5) التحصيل والسداد
  insert into ph.payments (no, kind, party_id, amount, account_id, at, client_uuid, source, legacy_no)
  select case x.kind when 'from_customer' then 'RC' when 'to_customer' then 'RF' else 'PY' end || '-' || extract(year from x.bday)::int || '-' ||
           lpad((row_number() over (partition by x.kind, extract(year from x.bday) order by x.ts, x.doc_key))::text, 6, '0'),
         x.kind, x.party_id, round(x.amount, 2), null, x.ts, md5('pf-pay-' || x.doc_key)::uuid, 'pharmafly', coalesce(x.legacy_no, x.doc_key)
  from (
    select p.*, (p.at at time zone v_tz) as ts, (p.at - make_interval(hours => v_start))::date as bday, coalesce(c.id, s.id::bigint) as party_id
    from stage.payments p
    left join ph.customers c on p.kind in ('from_customer', 'to_customer') and c.legacy_id = p.party_code
    left join ph.suppliers s on p.kind = 'to_supplier' and s.legacy_id = p.party_code
  ) x
  where x.party_id is not null and x.amount > 0;
  insert into ph.party_ledger (at, business_day, party_type, party_id, amount, doc_type, doc_id)
  select p.at, ph.business_day(p.at), case when p.kind = 'to_supplier' then 'supplier' else 'customer' end, p.party_id,
         case when p.kind = 'to_customer' then p.amount else -p.amount end, 'payment', p.id
  from ph.payments p where p.source = 'pharmafly';

  -- خصم التحصيل (Operation 15 في فارما فلاي) وأي تعديل حساب تاني من stage.party_adjustments: على الحساب بيومه، مش فلوس
  insert into ph.party_ledger (at, business_day, party_type, party_id, amount, doc_type, doc_id, note)
  select (a.at at time zone v_tz), (a.at - make_interval(hours => v_start))::date, a.party_type, coalesce(c.id, s.id::bigint),
         round(a.amount, 2), 'adjust', v_run, left(a.note, 300)
  from stage.party_adjustments a
  left join ph.customers c on a.party_type = 'customer' and c.legacy_id = a.party_code
  left join ph.suppliers s on a.party_type = 'supplier' and s.legacy_id = a.party_code
  where coalesce(c.id, s.id::bigint) is not null and round(a.amount, 2) <> 0;

  -- ---------------------------------------------------------------- 6) التسويات (جرد، تالف، تحويل)
  create temp table t_adj on commit drop as
  select nextval(pg_get_serial_sequence('ph.stock_adjustments', 'id')) as id, d.*,
         (d.at at time zone v_tz) as ts, (d.at - make_interval(hours => v_start))::date as bday
  from (select doc_key, min(at) as at, min(legacy_no) as legacy_no, min(reason) as reason,
               case when count(distinct location_code) = 1 then min(location_code) end as location_code
        from stage.adjustments group by doc_key) d;
  insert into ph.stock_adjustments (id, no, location_id, reason, at, source, legacy_no)
  overriding system value
  select a.id, 'ADJ-' || extract(year from a.bday)::int || '-' ||
               lpad((row_number() over (partition by extract(year from a.bday) order by a.ts, a.doc_key))::text, 6, '0'),
         l.id, a.reason, a.ts, 'pharmafly', coalesce(a.legacy_no, a.doc_key)
  from pg_temp.t_adj a left join ph.locations l on l.legacy_id = a.location_code;
  insert into ph.stock_moves (at, business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
  select a.ts, a.bday, s.item_code, coalesce(b1.id, bu.id), l.id, s.qty_units, coalesce(b1.unit_cost, bu.unit_cost), 'adjust', a.id
  from stage.adjustments s
  join pg_temp.t_adj a on a.doc_key = s.doc_key
  join ph.locations l on l.legacy_id = s.location_code
  join ph.items i on i.id = s.item_code
  left join ph.batches b1 on b1.legacy_key = s.batch_key and b1.item_id = s.item_code
  left join ph.batches bu on bu.legacy_key = 'U:' || s.item_code
  where s.qty_units <> 0;

  -- ---------------------------------------------------------------- 7) الترقيم يكمّل بعد آخر رقم
  insert into ph.doc_counters (doc_type, branch_id, year, last_no)
  select split_part(no, '-', 1), v_branch, split_part(no, '-', 2)::smallint, max(split_part(no, '-', 3)::integer)
  from (select no from ph.sales union all select no from ph.sale_returns union all select no from ph.purchase_invoices
        union all select no from ph.purchase_returns union all select no from ph.payments union all select no from ph.stock_adjustments) x
  where no is not null group by 1, 3;

  -- ---------------------------------------------------------------- 8) مشاكل التاريخ (بنعرضها، مش بنصلحها)
  -- بيع من غير رصيد: كل مرة رصيد الصنف في المكان بقى بالسالب بسبب بيع
  insert into ph.import_issues (run_id, kind, at, item_id, detail)
  select v_run, 'sold_without_stock', min(at), item_id, jsonb_build_object('times', count(*), 'location_id', location_id)
  from (
    select m.*, sum(m.qty_units) over w as bal, sum(m.qty_units) over w - m.qty_units as prev
    from ph.stock_moves m window w as (partition by m.item_id, m.location_id order by m.at, m.id)
  ) x
  where doc_type = 'sale' and bal < 0 and prev >= 0
  group by item_id, location_id;
  -- بيع من تشغيلة منتهية
  insert into ph.import_issues (run_id, kind, at, item_id, detail)
  select v_run, 'sold_expired', min(s.at), sl.item_id, jsonb_build_object('times', count(*), 'units', sum(sl.qty_units))
  from ph.sale_lines sl join ph.sales s on s.id = sl.sale_id join ph.batches b on b.id = sl.batch_id
  where b.expiry is not null and b.expiry < s.business_day
  group by sl.item_id;
  -- عملاء عدّوا حدّهم (بالحد الحالي)
  insert into ph.import_issues (run_id, kind, at, party, detail)
  select v_run, 'over_limit', min(x.at), c.name,
         jsonb_build_object('times', count(*), 'limit', c.credit_limit, 'max_balance', max(x.bal))
  from (select l.*, sum(l.amount) over (partition by l.party_id order by l.at, l.id) as bal
        from ph.party_ledger l where l.party_type = 'customer') x
  join ph.customers c on c.id = x.party_id
  where c.credit_limit > 0 and x.bal > c.credit_limit and x.doc_type = 'sale'
  group by c.id, c.name, c.credit_limit;
  -- أرقام تذاكر ناقصة (اتمسحت من فارمافلاي)
  insert into ph.import_issues (run_id, kind, ref, detail)
  select v_run, 'missing_numbers', 'tickets',
         jsonb_build_object('missing', sum(nxt - v - 1), 'gaps', count(*),
                            'first', (array_agg((v + 1) || case when nxt - v > 2 then '..' || (nxt - 1) else '' end order by v))[1:10])
  from (select v, lead(v) over (order by v) as nxt
        from (select legacy_no::bigint as v from ph.sales where source = 'pharmafly' and legacy_no ~ '^[0-9]{1,15}$'
              union select legacy_no::bigint from ph.sale_returns where source = 'pharmafly' and legacy_no ~ '^[0-9]{1,15}$'
              union select legacy_no::bigint from ph.payments where source = 'pharmafly' and legacy_no ~ '^[0-9]{1,15}$') n) g
  where nxt - v > 1
  having count(*) > 0;

  -- ---------------------------------------------------------------- 9) المطابقة مع فارمافلاي النهارده
  perform ph.rebuild_balances();
  if exists (select 1 from stage.current_stock) then
    create temp table t_target on commit drop as
    select l.id as location_id, c.item_code as item_id, coalesce(b1.id, bu.id) as batch_id, sum(c.qty_units) as qty
    from stage.current_stock c
    join ph.locations l on l.legacy_id = c.location_code
    join ph.items i on i.id = c.item_code
    left join ph.batches b1 on b1.legacy_key = c.batch_key and b1.item_id = c.item_code
    left join ph.batches bu on bu.legacy_key = 'U:' || c.item_code
    group by 1, 2, 3;
    create temp table t_diff on commit drop as
    select coalesce(t.item_id, b.item_id) as item_id, coalesce(t.location_id, b.location_id) as location_id,
           coalesce(t.batch_id, b.batch_id) as batch_id, coalesce(t.qty, 0) - coalesce(b.qty_units, 0) as diff
    from pg_temp.t_target t
    full join ph.stock_balances b on b.item_id = t.item_id and b.location_id = t.location_id and b.batch_id = t.batch_id
    where coalesce(t.qty, 0) <> coalesce(b.qty_units, 0);
    if exists (select 1 from pg_temp.t_diff) then
      insert into ph.stock_adjustments (no, reason, at, note, source)
      values (ph.next_doc_no('ADJ', v_branch, ph.business_day(p_cutover)), 'reconcile', p_cutover,
              'تسوية النقل: الرصيد = رصيد فارمافلاي وقت النسخة', 'pharmafly')
      returning id into v_adj;
      insert into ph.stock_moves (at, business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      select p_cutover, ph.business_day(p_cutover), d.item_id, d.batch_id, d.location_id, d.diff, b.unit_cost, 'adjust', v_adj
      from pg_temp.t_diff d join ph.batches b on b.id = d.batch_id;
      -- الفرق على مستوى الصنف بس هو اللي يهم (توزيع التشغيلات جوه نفس الصنف مش فرق)
      insert into ph.import_issues (run_id, kind, at, item_id, detail)
      select v_run, 'stock_reconciled', p_cutover, d.item_id,
             jsonb_build_object('diff_units', sum(d.diff),
                                'pharmafly_units', (select coalesce(sum(t.qty), 0) from pg_temp.t_target t where t.item_id = d.item_id),
                                'history_units', (select coalesce(sum(b.qty_units), 0) from ph.stock_balances b where b.item_id = d.item_id))
      from pg_temp.t_diff d group by d.item_id having sum(d.diff) <> 0;
    end if;
  end if;
  if exists (select 1 from stage.current_balances) then
    create temp table t_pdiff on commit drop as
    select coalesce(x.party_type, b.party_type) as party_type, coalesce(x.party_id, b.party_id) as party_id,
           coalesce(x.target, 0) - coalesce(b.balance, 0) as diff, coalesce(x.target, 0) as target, coalesce(b.balance, 0) as history
    from (select cb.party_type, coalesce(c.id, s.id::bigint) as party_id, sum(cb.balance) as target
          from stage.current_balances cb
          left join ph.customers c on cb.party_type = 'customer' and c.legacy_id = cb.party_code
          left join ph.suppliers s on cb.party_type = 'supplier' and s.legacy_id = cb.party_code
          group by 1, 2) x
    full join (select * from ph.party_balances where party_type in (select distinct party_type from stage.current_balances)) b
      on b.party_type = x.party_type and b.party_id = x.party_id
    where coalesce(x.target, 0) <> coalesce(b.balance, 0) and coalesce(x.party_id, b.party_id) is not null;
    insert into ph.party_ledger (at, business_day, party_type, party_id, amount, doc_type, doc_id, note)
    select p_cutover, ph.business_day(p_cutover), party_type, party_id, diff, 'adjust', v_run, 'تسوية النقل من فارمافلاي'
    from pg_temp.t_pdiff;
    insert into ph.import_issues (run_id, kind, at, party, detail)
    select v_run, 'balance_reconciled', p_cutover,
           coalesce((select c.name from ph.customers c where d.party_type = 'customer' and c.id = d.party_id),
                    (select s.name from ph.suppliers s where d.party_type = 'supplier' and s.id = d.party_id)),
           jsonb_build_object('party_type', d.party_type, 'diff', d.diff, 'pharmafly', d.target, 'history', d.history)
    from pg_temp.t_pdiff d;
  end if;
  perform ph.rebuild_balances();

  -- ---------------------------------------------------------------- 10) الملخص
  select jsonb_build_object(
    'items', (select count(*) from ph.items),
    'customers', (select count(*) from ph.customers),
    'suppliers', (select count(*) from ph.suppliers),
    'sales', (select count(*) from ph.sales),
    'sale_returns', (select count(*) from ph.sale_returns),
    'purchases', (select count(*) from ph.purchase_invoices),
    'purchase_returns', (select count(*) from ph.purchase_returns),
    'payments', (select count(*) from ph.payments),
    'party_adjustments', (select count(*) from stage.party_adjustments),
    'adjustments', (select count(*) from ph.stock_adjustments),
    'stock_moves', (select count(*) from ph.stock_moves),
    'ledger_orphans', (select count(*) from stage.stock_ledger g
                       where not exists (select 1 from pg_temp.t_sale s where s.doc_key = g.doc_key)
                         and not exists (select 1 from pg_temp.t_pur p where p.doc_key = g.doc_key)),
    'first_day', (select min(business_day) from ph.stock_moves),
    'last_day', (select max(business_day) from ph.sales),
    'skipped', jsonb_build_object(
       'sales', (select count(*) from stage.sales) - (select count(*) from pg_temp.t_sale),
       'sale_lines', (select count(*) from stage.sale_lines) - (select count(*) from pg_temp.t_sl),
       'purchases', (select count(*) from stage.purchases) - (select count(*) from pg_temp.t_pur),
       'purchase_lines', (select count(*) from stage.purchase_lines) - (select count(*) from pg_temp.t_pl),
       'payments', (select count(*) from stage.payments) - (select count(*) from ph.payments)),
    'issues', coalesce((select jsonb_object_agg(kind, n) from (select kind, count(*) as n from ph.import_issues where run_id = v_run group by kind) k), '{}')
  ) into v_summary;

  alter table ph.stock_moves enable trigger stock_moves_apply;
  alter table ph.party_ledger enable trigger party_ledger_apply;
  update ph.import_runs set finished_at = now(), summary = v_summary where id = v_run;
  update ph.settings set import_mode = false where id = 1;
  perform set_config('ph.importing', 'off', true);
  return v_summary;
end $$;
