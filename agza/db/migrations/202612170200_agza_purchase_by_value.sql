-- 202612170200_agza_purchase_by_value — أجزا (2026-12-17): «فاتورة بالقيمة» زي فارما فلاي في فواتير ومرتجع المشتريات.
-- المطلوب: الصنف اللي مالوش مخزون (pass_through أو track_stock = false، زي كود 1 «أصناف متنوعة») يتكتب سطر في فاتورة المشتريات
--   وفي اشعار مرتجع المشتريات. السطر ده مالوش تشغيلة ولا صلاحية ولا حركة مخزون، وقيمته (الكمية × السعر × (1 − الخصم)) بتدخل
--   إجمالي الفاتورة أو الاشعار وحساب المورد زي أي سطر. قانون التكلفة والربح مالهمش دعوة بيه (مش شرا صنف). وتعديل الفاتورة أو
--   الاشعار اللي فيه سطر زي ده وحذفهم شغالين بنفس القاعدة.
-- ليه: فارما فلاي بيدخل فواتير «بالقيمة» (فواتير وإشعارات مرتجع بقيمة بس، وتنزيل رصيد من حساب مورد) بسطر واحد كود 1 والكمية = القيمة
--   (سعر كود 1 = 1). أجزا كانت بترفضه: «مالوش مخزون: مايتشريش في فاتورة».
-- إزاي:
--   - ph.post_purchase_invoice: سطر الصنف ده من غير تشغيلة ولا حركة (batch_id فاضي)، وقيمته في الإجمالي وحساب المورد.
--   - ph.save_purchase_core / ph.edit_purchase_core: الرفض اتشال، والصلاحية بتتساب فاضية للسطر ده؛ والسطر القديم اللي من غير تشغيلة
--     بيتعدّل قيمته بس (كان «مالوش تشغيلة: مايتعدلش»). «−» على السطر ده مرفوض (المرتجع لوحده من «مرتجع مشتريات»).
--     سطر الصنف ده القديم اللي على تشغيلة بجد (اتحفظ قبل كده) بيفضل سطر مخزون زي الأول، في الفاتورة وفي المرتجع.
--   - ph.purchase_cost_points وإعادة نقط الفاتورة في التعديل: الصنف ده مالوش نقطة. وتكلفة بيع الصنف pass_through (سعره،
--     ph.sale_line_law_cost) مابتتحسبش تاني في تعديل أو حذف فاتورة (ph.delete_purchase كانت بتمسحها ومابترجعهاش).
--   - المرتجع: سطره على تشغيلة الصنف «من غير مخزون» (ph.no_stock_batch، لأن سطر المرتجع لازمله تشغيلة)، من غير «اختار صلاحية» ولا
--     الموجود، ومن غير حركة (ph.book_purchase_return). تعديل وحذف الاشعار بيرجّعوا بالظبط اللي طلع بالاشعار ده من المخزون.
--   - ph.purchase_edit_load وph.purchase_return_edit_load: "stockless" لكل سطر للشاشة.
-- الرجوع: أعد ph.purchase_cost_points() من 202612070100_agza_profit_cost_law، وph.post_purchase_invoice(bigint) من
--   202612062000_agza_supplier_amounts، وph.save_purchase_core(jsonb) وph.edit_purchase_core(jsonb) من 202612109800_agza_purchase_columns،
--   وph.purchase_edit_load(bigint) من 202612109900_agza_purchase_cost_mode، وph.delete_purchase(jsonb) من 202612106600_agza_purchase_delete،
--   وph.book_purchase_return(bigint) وph.save_purchase_return(jsonb) من 202612071700_agza_purchase_screen، وph.purchase_return_edit_load(bigint)
--   وph.edit_purchase_return(jsonb) وph.delete_purchase_return(jsonb) من 202612106700_agza_purchase_return_edit. (سطور «بالقيمة» اللي
--   اتحفظت بتفضل من غير تشغيلة: الفاتورة دي بتتعدل بالدوال الجديدة بس.)

-- -----------------------------------------------------------------------------------------------------
-- 1) قانون التكلفة: نفس 202612070100، والصنف اللي مالوش مخزون مالوش نقطة
create or replace function ph.purchase_cost_points() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'posted' and old.status is distinct from 'posted' then
    insert into ph.item_cost_points (item_id, day, unit_cost, purchase_id)
    select l.item_id, least(new.invoice_date, ph.business_day()), round(l.cost_total / (l.packs * greatest(i.pack_parts, 1)), 4), new.id
    from ph.purchase_invoice_lines l join ph.items i on i.id = l.item_id
    where l.invoice_id = new.id and l.cost_total > 0
      and not (i.pass_through or not i.track_stock)   -- «بالقيمة» (كود 1 «أصناف متنوعة»): مش شرا صنف، مالوش تكلفة في القانون
    order by l.id;
  end if;
  return null;
end $$;

-- -----------------------------------------------------------------------------------------------------
-- 2) الترحيل: نفس 202612062000، والسطر «بالقيمة» من غير تشغيلة ولا حركة
create or replace function ph.post_purchase_invoice(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare
  inv     ph.purchase_invoices;
  l       ph.purchase_invoice_lines;
  it      ph.items;
  v_units numeric;
  v_batch bigint;
  v_total numeric := 0;
  v_branch smallint;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select * into strict inv from ph.purchase_invoices where id = p_id for update;
  if inv.status <> 'draft' then raise exception 'الفاتورة دي اترحّلت قبل كده (%)', inv.no; end if;
  if not exists (select 1 from ph.purchase_invoice_lines where invoice_id = p_id) and inv.header_adjust = 0 then
    raise exception 'الفاتورة فاضية';
  end if;
  perform set_config('ph.price_source', 'purchase', true);

  for l in select * from ph.purchase_invoice_lines where invoice_id = p_id order by id loop
    select * into strict it from ph.items where id = l.item_id;
    -- «فاتورة بالقيمة» زي فارما فلاي (2026-12-17): صنف مالوش مخزون (pass_through أو track_stock = false، زي كود 1 «أصناف متنوعة»):
    -- سطره من غير تشغيلة ولا حركة مخزون، وقيمته في إجمالي الفاتورة وحساب المورد زي أي سطر
    if not (it.pass_through or not it.track_stock) then
      v_units := (l.packs + l.bonus_packs) * it.pack_parts;
      insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
      values (it.id, l.expiry, l.public_price, round(l.cost_total / v_units, 4), 'purchase')
      returning id into v_batch;
      insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (it.id, v_batch, inv.location_id, v_units, round(l.cost_total / v_units, 4), 'purchase', p_id);
      -- السطر بيتربط بالتشغيلة (التريجر بيسمح لأن الرأس لسه مسودة)
      update ph.purchase_invoice_lines set batch_id = v_batch where id = l.id;
    end if;
    -- السعر الرسمي بيزيد بس (التشغيلة القديمة بتفضل بسعرها)
    if it.public_price is null or l.public_price > it.public_price then
      update ph.items set public_price = l.public_price where id = it.id;
    end if;
    v_total := v_total + l.cost_total;
  end loop;

  -- اللي على الفاتورة كلها (خصم بالسالب، إضافة أو قيمة من غير صنف بالموجب)
  v_total := v_total + inv.header_adjust;
  if v_total < 0 then raise exception 'إجمالي الفاتورة بالسالب (%)', v_total; end if;
  if inv.paid_amount > v_total then raise exception 'المدفوع (%) أكتر من الفاتورة (%)', inv.paid_amount, v_total; end if;
  insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id)
  values ('supplier', inv.supplier_id, v_total, 'purchase', p_id);
  if inv.paid_amount > 0 then
    insert into ph.money_moves (account_id, amount, doc_type, doc_id) values (inv.paid_account_id, -inv.paid_amount, 'purchase', p_id);
    insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id)
    values ('supplier', inv.supplier_id, -inv.paid_amount, 'payment', p_id);
  end if;

  select branch_id into v_branch from ph.locations where id = inv.location_id;
  update ph.purchase_invoices
     set status = 'posted', posted_at = now(), total = v_total, no = ph.next_doc_no('PI', v_branch, inv.invoice_date)
   where id = p_id
  returning no into inv.no;
  update ph.purchase_orders set status = 'received' where id = inv.order_id and status = 'sent';
  return inv.no;
end $$;

-- -----------------------------------------------------------------------------------------------------
-- 3) الحفظ: نفس 202612109800، والصنف اللي مالوش مخزون بيتكتب «بالقيمة» (من غير صلاحية، ومن غير «−»)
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
-- 4) التعديل: نفس 202612109800، وسطر «بالقيمة» بيتضاف ويتعدّل ويتمسح بقيمته بس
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
  if exists (select 1 from ph.purchase_invoices x where x.supplier_id = v_sup.id and x.supplier_doc_no = v_doc and x.id <> v_id) then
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
-- 5) الفاتورة بسطورها للشاشة: نفس 202612109900 + "stockless" لكل سطر
create or replace function ph.purchase_edit_load(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb := ph.purchase_edit_load_core(p_id);
  x ph.purchase_extras;
begin
  if v is null then return null; end if;
  select * into x from ph.purchase_extras e where e.invoice_id = p_id;
  return v || jsonb_build_object(
    'vat_total', coalesce((select pv.vat_total from ph.purchase_vat pv where pv.invoice_id = p_id), 0),
    'one_pct', coalesce((select pv.one_pct from ph.purchase_vat pv where pv.invoice_id = p_id), false),
    'one_pct_value', coalesce((select pv.one_pct_value from ph.purchase_vat pv where pv.invoice_id = p_id), 0),
    'ref2', x.ref2, 'extra_discount', coalesce(x.extra_discount, 0), 'extra_charge', coalesce(x.extra_charge, 0),
    'cost_mode', coalesce(x.cost_mode, false),
    'lines', coalesce((select jsonb_agg(t.x || jsonb_build_object('tax', coalesce(lv.tax, 0), 'vat_pct', coalesce(lv.vat_pct, 0), 'patch', pp.patch_no,
                                                                  'cost_exact', round(pl.cost_total / nullif(pl.packs, 0), 12),
                                                                  'stockless', pl.id is not null and pl.batch_id is null
                                                                    and coalesce((select i.pass_through or not i.track_stock from ph.items i where i.id = pl.item_id), false))
                                        || ph.packs_split((t.x ->> 'packs')::numeric, (t.x ->> 'parts')::integer) order by t.o)
                       from jsonb_array_elements(v -> 'lines') with ordinality as t(x, o)
                       left join ph.purchase_invoice_lines pl on pl.id = (t.x ->> 'line_id')::bigint
                       left join ph.purchase_line_vat lv on lv.line_id = (t.x ->> 'line_id')::bigint
                       left join ph.purchase_line_patch pp on pp.line_id = (t.x ->> 'line_id')::bigint), '[]'::jsonb));
end $$;
comment on function ph.purchase_edit_load(bigint) is '«تعديل» فاتورة مشتريات: ph.purchase_edit_load_core ومعاها ضريبة كل سطر و«1% ضريبة»، والكمية علب + «أجزاء»، ورقم التشغيلة، ورقم المنشأة والخصم والتكاليف الإضافية، و«نوع الفاتورة» وتكلفة العلبة بالظبط، والسطر «بالقيمة» (stockless: من غير تشغيلة ولا صلاحية)';

-- -----------------------------------------------------------------------------------------------------
-- 6) حذف الفاتورة: نفس 202612106600، وتكلفة بيع الصنف اللي مالوش مخزون مابتتمسحش
create or replace function ph.delete_purchase(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     bigint := (p ->> 'purchase_id')::bigint;
  v_uuid   uuid := (p ->> 'client_uuid')::uuid;
  v_inv    ph.purchase_invoices;
  e        ph.purchase_edits;
  ol       ph.purchase_invoice_lines;
  it       ph.items;
  v_block  text;
  v_back   text;
  v_allow  boolean;
  v_before jsonb;
  v_day    date;
  v_lday   date;
  v_u0     numeric;
  v_bal    numeric;
  v_n      integer := 0;
  v_items  bigint[] := '{}';
  v_from   date;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  -- نفس الحذف اتبعت قبل كده (النت قطع بعد ما اتسجل): رجّع اللي اتسجل
  select * into e from ph.purchase_edits where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('purchase_id', e.purchase_id, 'no', (select x.no from ph.purchase_invoices x where x.id = e.purchase_id),
                              'code', e.before ->> 'code', 'old_total', e.old_total, 'deleted', true, 'repeat', true);
  end if;

  select * into v_inv from ph.purchase_invoices where id = v_id for update;
  v_block := ph.purchase_edit_block(v_id);
  if v_block is not null then raise exception '%', v_block using errcode = '42501'; end if;
  select coalesce(x.credit_note_no, x.no) into v_back from ph.purchase_returns x
  where x.purchase_id = v_id and x.status = 'posted' order by x.id limit 1;
  if v_back is not null then
    raise exception 'على الفاتورة اشعار مرتجع (%): مابتتمسحش. عدّل سطورها بدل الحذف', v_back;
  end if;
  if v_inv.paid_amount > 0 or exists (select 1 from ph.settled_purchases x where x.doc_type = 'purchase' and x.doc_id = v_id) then
    raise exception 'الفاتورة دي اتسدد منها للمورد: مابتتمسحش. عدّلها أو اعمل مرتجع';
  end if;
  v_before := ph.purchase_edit_load(v_id);
  select coalesce(min(m.business_day), ph.business_day(v_inv.posted_at)) into v_day
  from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = v_id;
  select coalesce(min(g.business_day), v_day) into v_lday
  from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase' and g.doc_id = v_id;
  v_allow := coalesce((select s.allow_negative_stock from ph.settings s where s.id = 1), false);

  perform set_config('ph.editing_purchase', v_id::text, true);

  -- كل سطر: اللي دخل المخزون بيطلع (لو لسه موجود كله في مخزن الفاتورة)، والسطر بيتشال
  for ol in select * from ph.purchase_invoice_lines x where x.invoice_id = v_id order by x.id loop
    select * into it from ph.items where id = ol.item_id;
    select coalesce(sum(m.qty_units), 0) into v_u0
    from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = v_id and m.batch_id = ol.batch_id;
    if not v_allow then
      select coalesce(sum(b.qty_units), 0) into v_bal from ph.stock_balances b where b.batch_id = ol.batch_id and b.location_id = v_inv.location_id;
      if v_bal < v_u0 then
        raise exception 'من % اتباع أو اتنقل جزء (الموجود % علبة من %): الفاتورة مابتتمسحش. عدّلها وقلّل السطر ده على قد الموجود', it.name_en,
          trim_scale(round(v_bal / greatest(it.pack_parts, 1), 2)), trim_scale(round(v_u0 / greatest(it.pack_parts, 1), 2));
      end if;
    end if;
    if v_u0 <> 0 then
      insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (v_day, ol.item_id, ol.batch_id, v_inv.location_id, -v_u0, (select b.unit_cost from ph.batches b where b.id = ol.batch_id), 'purchase', v_id);
    end if;
    delete from ph.purchase_invoice_lines where id = ol.id;
    v_items := v_items || ol.item_id;
    v_n := v_n + 1;
  end loop;

  update ph.purchase_invoices set status = 'deleted', supplier_doc_no = null, header_adjust = 0, total = 0 where id = v_id;

  -- حساب المورد: الفاتورة بتطلع منه، بيوم الفاتورة في الحساب
  if coalesce(v_inv.total, 0) <> 0 then
    insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
    values (v_lday, 'supplier', v_inv.supplier_id, -v_inv.total, 'purchase', v_id, 'حذف فاتورة مشتريات');
  end if;

  -- قانون التكلفة: نقط الفاتورة بتتشال، وتكلفة البيع من يومها لأصنافها بتتحسب تاني (من الفاتورة اللي قبلها)
  select min(c.day), v_items || coalesce(array_agg(distinct c.item_id), '{}') into v_from, v_items
  from ph.item_cost_points c where c.purchase_id = v_id;
  delete from ph.item_cost_points where purchase_id = v_id;
  if v_from is not null then
    -- الصنف pass_through (كود 1): تكلفة بيعه سعره مش من الفاتورة: مابتتحسبش تاني (كانت بتتمسح هنا ومابترجعش)
    v_items := array(select distinct t.u from unnest(v_items) as t(u) join ph.items i on i.id = t.u where not i.pass_through);
    delete from ph.sale_line_costs c using ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
     where c.sale_line_id = sl.id and sl.item_id = any (v_items) and s.business_day >= v_from;
    insert into ph.sale_line_costs (sale_line_id, law_cost)
    select sl.id, x.unit_cost
    from ph.sale_lines sl join ph.sales s on s.id = sl.sale_id join ph.items i on i.id = sl.item_id
    cross join lateral (select c.unit_cost from ph.item_cost_points c where c.item_id = sl.item_id and c.day <= s.business_day
                        order by c.day desc, c.id desc limit 1) x
    where sl.item_id = any (v_items) and s.business_day >= v_from and not i.pass_through;
    delete from ph.sales_day_cost where business_day >= v_from;   -- تكلفة الأيام المحفوظة تتحسب تاني
  end if;

  insert into ph.purchase_edits (purchase_id, client_uuid, old_total, new_total, changes, before)
  values (v_id, v_uuid, coalesce(v_inv.total, 0), 0,
          jsonb_build_array(jsonb_build_object('kind', 'delete_invoice', 'code', v_inv.supplier_doc_no, 'lines', v_n)), v_before);
  perform set_config('ph.editing_purchase', '', true);
  return jsonb_build_object('purchase_id', v_id, 'no', v_inv.no, 'code', v_inv.supplier_doc_no, 'old_total', coalesce(v_inv.total, 0),
                            'lines', v_n, 'deleted', true, 'repeat', false);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- 7) ترحيل المرتجع: نفس 202612071700، والسطر «بالقيمة» من غير حركة مخزون
create or replace function ph.book_purchase_return(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare
  r       ph.purchase_returns;
  l       ph.purchase_return_lines;
  bt      ph.batches;
  it      ph.items;
  v_value numeric;
  v_total numeric := 0;
  v_branch smallint;
begin
  select * into strict r from ph.purchase_returns where id = p_id for update;
  if r.status <> 'draft' then raise exception 'المرتجع ده اترحّل قبل كده'; end if;
  for l in select * from ph.purchase_return_lines where return_id = p_id loop
    select * into strict bt from ph.batches where id = l.batch_id;
    select * into strict it from ph.items where id = bt.item_id;
    v_value := coalesce(l.value, round(coalesce(bt.unit_cost, 0) * l.qty_units, 2));
    -- «بالقيمة» (2026-12-17): صنف مالوش مخزون (كود 1 «أصناف متنوعة») على تشغيلته «من غير مخزون»: قيمته بس، من غير حركة مخزون
    if not ((it.pass_through or not it.track_stock) and bt.source = 'unbatched') then
      insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (bt.item_id, bt.id, r.location_id, -l.qty_units, bt.unit_cost, 'purchase_return', p_id);
    end if;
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

-- -----------------------------------------------------------------------------------------------------
-- 8) حفظ المرتجع: نفس 202612071700، والصنف اللي مالوش مخزون من غير صلاحية ولا رصيد
create or replace function ph.save_purchase_return(p jsonb) returns jsonb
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
  v_nb    bigint;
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
    if (it.pass_through or not it.track_stock) and (l ->> 'batch_id') is null then
      -- «بالقيمة» (2026-12-17): مالوش صلاحية ولا رصيد؛ السطر على تشغيلة الصنف «من غير مخزون» (ph.no_stock_batch) وقيمته بس.
      -- (سطره القديم اللي على تشغيلة بجد بيفضل زي الأول)
      v_nb := ph.no_stock_batch(it.id);
      select * into bt from ph.batches where id = v_nb;
    else
      select * into bt from ph.batches where id = (l ->> 'batch_id')::bigint and item_id = it.id;
      if not found then raise exception 'اختار صلاحية % من الموجود', it.name_en; end if;
    end if;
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
      'name', it.name_en, 'parts', it.pack_parts, 'x', bt.expiry, 'free', (it.pass_through or not it.track_stock) and bt.source = 'unbatched'));
    v_sum := v_sum + v_value;
  end loop;

  -- مايرجعش أكتر من الموجود في الصلاحية دي في المخزن ده
  for r in select e.key::bigint as batch_id, (e.value ->> 'q')::numeric as q, e.value ->> 'name' as name,
                  (e.value ->> 'parts')::numeric as parts, (e.value ->> 'x')::date as x,
                  coalesce((e.value ->> 'free')::boolean, false) as free
           from jsonb_each(v_acc) e loop
    select coalesce(max(sb.qty_units), 0) into v_have from ph.stock_balances sb where sb.batch_id = r.batch_id and sb.location_id = v_loc.id;
    if r.q > v_have and not r.free then   -- «بالقيمة»: مالوش رصيد يتقاس عليه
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

-- -----------------------------------------------------------------------------------------------------
-- 9) الاشعار بسطوره للشاشة: نفس 202612106700 + "stockless" لكل سطر
create or replace function ph.purchase_return_edit_load(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_block text;
  v       jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  v_block := ph.purchase_return_edit_block(p_id);
  if v_block is not null then raise exception '%', v_block using errcode = '42501'; end if;
  select jsonb_build_object(
    'id', x.id, 'no', x.no, 'code', x.credit_note_no, 'day', coalesce(x.return_date, ph.business_day(x.posted_at)),
    'location_id', x.location_id, 'location', lo.name, 'supplier', jsonb_build_object('id', s.id, 'name', s.name, 'no', s.legacy_id),
    'total', x.total, 'adjust', x.header_adjust,
    'settled', exists (select 1 from ph.settled_purchases y where y.doc_type = 'purchase_return' and y.doc_id = x.id),
    -- السعر زي الحفظ: سعر الكارت، والخصم من القيمة المحفوظة (ولو القيمة أكبر من سعر الكارت: السعر = القيمة ÷ العلب، والخصم صفر)
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object(
               'item_id', y.item_id, 'name', y.name_en, 'ar', y.name_ar, 'parts', y.parts, 'unit', y.unit_name,
               'batch_id', y.batch_id, 'expiry', y.expiry, 'units', y.units, 'packs', y.pk, 'price', q.pr, 'value', y.v,
               'disc', case when y.pk * q.pr > 0 then round(greatest(0, 100 * (1 - y.v / (y.pk * q.pr))), 6) else 0 end,
               'have', y.units + coalesce((select sum(sb.qty_units) from ph.stock_balances sb where sb.batch_id = y.batch_id and sb.location_id = x.location_id), 0),
               'card_price', y.cp, 'onhand', coalesce((select sum(sb.qty_units) from ph.stock_balances sb where sb.item_id = y.item_id), 0),
               'stockless', y.free)
             order by y.name_en, y.expiry)
      from (select it.id as item_id, it.name_en, it.name_ar, greatest(it.pack_parts, 1) as parts, it.unit_name, b.id as batch_id, b.expiry,
                   l.qty_units as units, round(l.qty_units / greatest(it.pack_parts, 1), 2) as pk, it.public_price as cp,
                   coalesce(l.value, round(l.qty_units * coalesce(b.unit_cost, 0), 2)) as v,
                   (it.pass_through or not it.track_stock) and b.source = 'unbatched'
                   and not exists (select 1 from ph.stock_moves m where m.doc_type = 'purchase_return' and m.doc_id = x.id and m.batch_id = b.id) as free
            from ph.purchase_return_lines l join ph.batches b on b.id = l.batch_id join ph.items it on it.id = b.item_id
            where l.return_id = x.id) y
      cross join lateral (select case when coalesce(y.cp, 0) > 0 and y.cp * y.pk >= y.v then y.cp
                                      else round(ceil(y.v / greatest(y.pk, 0.01) * 100) / 100, 2) end as pr) q), '[]'::jsonb))
    into v
  from ph.purchase_returns x
  join ph.suppliers s on s.id = x.supplier_id
  left join ph.locations lo on lo.id = x.location_id
  where x.id = p_id;
  return v;
end $$;

-- -----------------------------------------------------------------------------------------------------
-- 10) تعديل المرتجع: نفس 202612106700، والمخزون بالفرق عن اللي طلع فعلاً (السطر «بالقيمة» مالوش حركة)
create or replace function ph.edit_purchase_return(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id      bigint := (p ->> 'return_id')::bigint;
  v_uuid    uuid := (p ->> 'client_uuid')::uuid;
  v_doc     text := nullif(btrim(coalesce(p ->> 'credit_note_no', '')), '');
  x         ph.purchase_returns;
  e         ph.purchase_return_edits;
  v_sup     ph.suppliers;
  v_loc     ph.locations;
  l         jsonb;
  it        ph.items;
  bt        ph.batches;
  r         record;
  v_block   text;
  v_settled boolean;
  v_before  jsonb;
  v_date    date;
  v_day     date;
  v_lday    date;
  v_packs   numeric;
  v_bonus   numeric;
  v_d1      numeric;
  v_d2      numeric;
  v_price   numeric;
  v_value   numeric;
  v_acc     jsonb := '{}';
  v_key     text[];
  v_have    numeric;
  v_exp     boolean := true;
  v_sum     numeric := 0;
  v_net     numeric;
  v_changes jsonb := '[]'::jsonb;
  v_lines   boolean := false;
  v_nb      bigint;
  v_s1      numeric;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  select * into e from ph.purchase_return_edits where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('return_id', e.return_id, 'no', (select y.no from ph.purchase_returns y where y.id = e.return_id),
                              'total', e.new_total, 'old_total', e.old_total, 'changes', jsonb_array_length(e.changes), 'repeat', true);
  end if;

  select * into x from ph.purchase_returns where id = v_id for update;
  v_block := ph.purchase_return_edit_block(v_id);
  if v_block is not null then raise exception '%', v_block using errcode = '42501'; end if;
  v_before := ph.purchase_return_edit_load(v_id);
  v_settled := exists (select 1 from ph.settled_purchases y where y.doc_type = 'purchase_return' and y.doc_id = v_id);
  select coalesce(min(m.business_day), ph.business_day(x.posted_at)) into v_day
  from ph.stock_moves m where m.doc_type = 'purchase_return' and m.doc_id = v_id;
  select coalesce(min(g.business_day), v_day) into v_lday
  from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase_return' and g.doc_id = v_id;
  select * into v_loc from ph.locations where id = x.location_id;

  -- الرأس
  select * into v_sup from ph.suppliers where id = coalesce((p ->> 'supplier_id')::integer, x.supplier_id);
  if not found then raise exception 'اختار المورد'; end if;
  if v_sup.id <> x.supplier_id then
    if not v_sup.active then raise exception 'المورد % موقوف', v_sup.name; end if;
    if v_settled then raise exception 'الاشعار ده اتقفل في «سداد»: موردُه مايتغيرش'; end if;
  end if;
  if char_length(v_doc) > 60 then raise exception 'رقم الاشعار طويل: أقصاه 60 حرف'; end if;
  v_date := coalesce((p ->> 'return_date')::date, x.return_date, v_day);
  if v_date > current_date then raise exception 'تاريخ الاشعار (%) بعد النهارده', v_date; end if;
  if (p ->> 'location_id') is not null and (p ->> 'location_id')::smallint is distinct from x.location_id then
    raise exception 'مخزن الاشعار مايتغيرش في التعديل: امسح الاشعار واعمله من المخزن الصح';
  end if;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'المرتجع فاضي: لو عايز تلغيه كله استعمل «حذف الاشعار»'; end if;

  -- السطور: نفس الصلاحية في أكتر من سطر بتتجمع (زي الحفظ)
  for l in select * from jsonb_array_elements(p -> 'lines') loop
    select * into it from ph.items where id = (l ->> 'item_id')::bigint;
    if not found then raise exception 'صنف مش موجود: %', l ->> 'item_id'; end if;
    if (it.pass_through or not it.track_stock) and (l ->> 'batch_id') is null then
      -- «بالقيمة» (2026-12-17): مالوش صلاحية ولا رصيد؛ السطر على تشغيلة الصنف «من غير مخزون» (ph.no_stock_batch) وقيمته بس.
      -- (سطره القديم اللي على تشغيلة بجد بيفضل زي الأول)
      v_nb := ph.no_stock_batch(it.id);
      select * into bt from ph.batches where id = v_nb;
    else
      select * into bt from ph.batches where id = (l ->> 'batch_id')::bigint and item_id = it.id;
      if not found then raise exception 'اختار صلاحية % من الموجود', it.name_en; end if;
    end if;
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
      'item', it.id, 'name', it.name_en, 'parts', it.pack_parts, 'x', bt.expiry, 'cost', bt.unit_cost));
    v_sum := v_sum + v_value;
  end loop;

  perform set_config('ph.editing_return', v_id::text, true);

  -- كل صلاحية: القديم والجديد. الزيادة بتطلع من المخزون (لو موجودة)، والنقص بيرجع، بيوم حركة الاشعار الأصلية
  for r in
    select coalesce(n.batch_id, o.batch_id) as batch_id, coalesce(o.q, 0) as q0, coalesce(n.q, 0) as q1, o.v as v0, n.v as v1,
           coalesce(n.item, b.item_id) as item_id, coalesce(n.name, i.name_en) as name, coalesce(n.parts, i.pack_parts) as parts,
           b.expiry as x, b.unit_cost as cost, (i.pass_through or not i.track_stock) and b.source = 'unbatched' as free,
           coalesce((select -sum(m.qty_units) from ph.stock_moves m
                     where m.doc_type = 'purchase_return' and m.doc_id = v_id and m.batch_id = b.id), 0) as m0
    from (select e2.key::bigint as batch_id, (e2.value ->> 'q')::numeric as q, (e2.value ->> 'v')::numeric as v,
                 (e2.value ->> 'item')::bigint as item, e2.value ->> 'name' as name, (e2.value ->> 'parts')::numeric as parts
          from jsonb_each(v_acc) e2) n
    full join (select rl.batch_id, rl.qty_units as q, coalesce(rl.value, 0) as v from ph.purchase_return_lines rl where rl.return_id = v_id) o
      on o.batch_id = n.batch_id
    join ph.batches b on b.id = coalesce(n.batch_id, o.batch_id)
    join ph.items i on i.id = b.item_id
  loop
    -- المخزون بالفرق عن اللي طلع فعلاً بالاشعار ده من التشغيلة دي (m0)؛ والسطر «بالقيمة» (2026-12-17) مابيطلّعش حاجة
    v_s1 := case when r.free and r.m0 = 0 then 0 else r.q1 end;
    if v_s1 > r.m0 then
      select coalesce(sum(sb.qty_units), 0) into v_have from ph.stock_balances sb where sb.batch_id = r.batch_id and sb.location_id = x.location_id;
      if v_s1 - r.m0 > v_have then
        raise exception 'المرتجع من % (صلاحية %) أكتر من الموجود في %: الموجود % علبة', r.name,
          coalesce(to_char(r.x, 'MM/YYYY'), 'من غير'), v_loc.name, trim_scale(round((v_have + r.m0) / greatest(r.parts, 1), 2));
      end if;
    end if;
    if v_s1 <> r.m0 then
      insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (v_day, r.item_id, r.batch_id, x.location_id, r.m0 - v_s1, r.cost, 'purchase_return', v_id);
    end if;
    if r.q1 > 0 and (r.x is null or r.x >= current_date) then v_exp := false; end if;
    if r.q0 = 0 then
      v_changes := v_changes || jsonb_build_object('kind', 'add', 'item_id', r.item_id, 'name', r.name, 'expiry', r.x, 'after', jsonb_build_object('units', r.q1, 'value', r.v1));
      v_lines := true;
    elsif r.q1 = 0 then
      v_changes := v_changes || jsonb_build_object('kind', 'delete', 'item_id', r.item_id, 'name', r.name, 'expiry', r.x, 'before', jsonb_build_object('units', r.q0, 'value', r.v0));
      v_lines := true;
    elsif r.q1 <> r.q0 or r.v1 <> r.v0 then
      v_changes := v_changes || jsonb_build_object('kind', 'edit', 'item_id', r.item_id, 'name', r.name, 'expiry', r.x,
        'before', jsonb_build_object('units', r.q0, 'value', r.v0), 'after', jsonb_build_object('units', r.q1, 'value', r.v1));
      v_lines := true;
    end if;
  end loop;
  if v_lines then
    delete from ph.purchase_return_lines where return_id = v_id;
    insert into ph.purchase_return_lines (return_id, batch_id, qty_units, value)
    select v_id, e2.key::bigint, (e2.value ->> 'q')::numeric, (e2.value ->> 'v')::numeric from jsonb_each(v_acc) e2;
  end if;

  v_net := coalesce(round((p ->> 'net_total')::numeric, 2), v_sum + x.header_adjust);
  if v_net < 0 then raise exception 'إجمالي المرتجع بالسالب'; end if;
  if v_doc is distinct from x.credit_note_no then
    v_changes := v_changes || jsonb_build_object('kind', 'doc', 'before', x.credit_note_no, 'after', v_doc);
  end if;
  if v_date is distinct from x.return_date then
    v_changes := v_changes || jsonb_build_object('kind', 'date', 'before', x.return_date, 'after', v_date);
  end if;
  if v_sup.id <> x.supplier_id then
    v_changes := v_changes || jsonb_build_object('kind', 'supplier', 'before', (select s.name from ph.suppliers s where s.id = x.supplier_id), 'after', v_sup.name);
  end if;
  if v_net <> x.total then
    v_changes := v_changes || jsonb_build_object('kind', 'total', 'before', x.total, 'after', v_net);
  end if;
  if jsonb_array_length(v_changes) = 0 then
    perform set_config('ph.editing_return', '', true);
    return jsonb_build_object('return_id', v_id, 'no', x.no, 'total', x.total, 'old_total', x.total, 'changes', 0, 'unchanged', true, 'repeat', false);
  end if;

  update ph.purchase_returns
     set supplier_id = v_sup.id, credit_note_no = v_doc, return_date = v_date, header_adjust = v_net - v_sum, total = v_net,
         reason = case when v_lines then (case when v_exp then 'expiry' else 'other' end) else reason end
   where id = v_id;

  -- حساب المورد: الاشعار بيقلّل اللي علينا، فالفرق بالسالب (والمورد اللي اتغيّر: بيطلع من حساب الأول ويدخل حساب الجديد)
  if v_sup.id <> x.supplier_id then
    if x.total <> 0 then
      insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
      values (v_lday, 'supplier', x.supplier_id, x.total, 'purchase_return', v_id, 'تعديل مرتجع مشتريات: المورد اتغيّر');
    end if;
    if v_net <> 0 then
      insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
      values (v_lday, 'supplier', v_sup.id, -v_net, 'purchase_return', v_id, 'تعديل مرتجع مشتريات');
    end if;
  elsif v_net <> x.total then
    insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
    values (v_lday, 'supplier', v_sup.id, x.total - v_net, 'purchase_return', v_id, 'تعديل مرتجع مشتريات');
  end if;

  insert into ph.purchase_return_edits (return_id, client_uuid, old_total, new_total, changes, before)
  values (v_id, v_uuid, x.total, v_net, v_changes, v_before);
  perform set_config('ph.editing_return', '', true);
  return jsonb_build_object('return_id', v_id, 'no', x.no, 'code', v_doc, 'total', v_net, 'old_total', x.total,
                            'lines_total', v_sum, 'changes', jsonb_array_length(v_changes), 'repeat', false);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- 11) حذف المرتجع: نفس 202612106700، واللي بيرجع المخزون = اللي طلع فعلاً بالاشعار
create or replace function ph.delete_purchase_return(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     bigint := (p ->> 'return_id')::bigint;
  v_uuid   uuid := (p ->> 'client_uuid')::uuid;
  x        ph.purchase_returns;
  e        ph.purchase_return_edits;
  rl       ph.purchase_return_lines;
  bt       ph.batches;
  v_block  text;
  v_before jsonb;
  v_day    date;
  v_lday   date;
  v_n      integer := 0;
  v_out    numeric;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  select * into e from ph.purchase_return_edits where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('return_id', e.return_id, 'no', (select y.no from ph.purchase_returns y where y.id = e.return_id),
                              'code', e.before ->> 'code', 'old_total', e.old_total, 'deleted', true, 'repeat', true);
  end if;

  select * into x from ph.purchase_returns where id = v_id for update;
  v_block := ph.purchase_return_edit_block(v_id);
  if v_block is not null then raise exception '%', v_block using errcode = '42501'; end if;
  if exists (select 1 from ph.settled_purchases y where y.doc_type = 'purchase_return' and y.doc_id = v_id) then
    raise exception 'الاشعار ده اتقفل في «سداد»: مابيتمسحش، عدّله';
  end if;
  v_before := ph.purchase_return_edit_load(v_id);
  select coalesce(min(m.business_day), ph.business_day(x.posted_at)) into v_day
  from ph.stock_moves m where m.doc_type = 'purchase_return' and m.doc_id = v_id;
  select coalesce(min(g.business_day), v_day) into v_lday
  from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase_return' and g.doc_id = v_id;

  perform set_config('ph.editing_return', v_id::text, true);
  -- اللي رجع للمورد بيرجع المخزون (في مخزن الاشعار، بيوم حركته)
  for rl in select * from ph.purchase_return_lines y where y.return_id = v_id loop
    select * into bt from ph.batches where id = rl.batch_id;
    -- اللي طلع فعلاً بالاشعار ده من التشغيلة دي بيرجع (والسطر «بالقيمة» ماطلّعش حاجة، 2026-12-17)
    select coalesce(-sum(m.qty_units), 0) into v_out from ph.stock_moves m
     where m.doc_type = 'purchase_return' and m.doc_id = v_id and m.batch_id = rl.batch_id;
    if v_out <> 0 then
      insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (v_day, bt.item_id, bt.id, x.location_id, v_out, bt.unit_cost, 'purchase_return', v_id);
    end if;
    v_n := v_n + 1;
  end loop;
  delete from ph.purchase_return_lines where return_id = v_id;
  update ph.purchase_returns set status = 'deleted', header_adjust = 0, total = 0 where id = v_id;
  if coalesce(x.total, 0) <> 0 then
    insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
    values (v_lday, 'supplier', x.supplier_id, x.total, 'purchase_return', v_id, 'حذف مرتجع مشتريات');
  end if;
  insert into ph.purchase_return_edits (return_id, client_uuid, old_total, new_total, changes, before)
  values (v_id, v_uuid, coalesce(x.total, 0), 0,
          jsonb_build_array(jsonb_build_object('kind', 'delete_return', 'code', x.credit_note_no, 'lines', v_n)), v_before);
  perform set_config('ph.editing_return', '', true);
  return jsonb_build_object('return_id', v_id, 'no', x.no, 'code', x.credit_note_no, 'old_total', coalesce(x.total, 0),
                            'lines', v_n, 'deleted', true, 'repeat', false);
end $$;
