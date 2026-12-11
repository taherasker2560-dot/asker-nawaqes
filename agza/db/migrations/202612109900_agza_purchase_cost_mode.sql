-- 202612109900_agza_purchase_cost_mode — أجزا (2026-12-11): «نوع الفاتورة» في فاتورة الشرا زي فارما فلاي (البند 245)، و«تعديل سعر البيع» (261).
--   1) «بحساب سعر التكلفة لكل صنف» (فارما فلاي PurchaseInvoices.InvoiceType = 1): ph.purchase_extras.cost_mode، والسطر بييجي بـ"cost"
--      (تكلفة العلبة) بدل الخصم. ph.save_purchase / ph.edit_purchase بيحوّلوه لخصم بدقة عالية قبل _core (ph.purchase_line_costs)، فإجمالي
--      السطر = العدد × التكلفة بالظبط (فارما فلاي بيقرّب الخصم لرقمين فالتكلفة بتتغير شوية). التكلفة أعلى من سعر البيع مش مقبولة: سعر البيع
--      يتعدّل الأول (I أو «تعديل سعر البيع»). السطر من غير "cost" زي الأول بالظبط، و_core مااتلمسوش.
--   2) «تعديل سعر البيع» (frmPurchaseCostUpdater) في الشاشة: الأسعار الجديدة بتتكتب في كارت الصنف مع الفاتورة (set_price زي I)،
--      و«مع الحفاظ على نسبة الخصم» محتاج خصم آخر شرا أو نسبة الخصم في الكارت: ph.purchase_item بيرجّع card_disc وcard_disc2.
--   3) ph.purchase_edit_load: cost_mode وتكلفة العلبة بالظبط لكل سطر (cost_exact)؛ ph.purchase_view: cost_mode.
--   4) النقل: stage.purchases.invoice_type، وph.import_purchase_extras بيكتب cost_mode.
-- الرجوع: ph.save_purchase / ph.edit_purchase / ph.write_purchase_extras / ph.purchase_extras_state / ph.purchase_edit_load / ph.purchase_view /
--   ph.import_purchase_extras من 202612109800، وph.purchase_item من 202612109600؛ drop function ph.purchase_line_costs(jsonb)؛
--   alter table ph.purchase_extras drop column cost_mode؛ alter table stage.purchases drop column invoice_type.

alter table ph.purchase_extras add column cost_mode boolean not null default false;
comment on column ph.purchase_extras.cost_mode is '«نوع الفاتورة»: بحساب سعر التكلفة لكل صنف (فارما فلاي InvoiceType = 1)؛ من غيره = بحساب نسبة الخصم للأصناف';
comment on table ph.purchase_extras is '«رقم المنشأة للفاتورة» و«خصم اضافى» / «تكاليف اضافية» و«نوع الفاتورة» على فاتورة الشرا كلها. الخصم والتكاليف جوه header_adjust، والإجمالي زي ما هو';
alter table stage.purchases add column invoice_type smallint;

-- -----------------------------------------------------------------------------------------------------
-- 1) السطر بـ"cost": الخصم اللي يطلّع نفس التكلفة (مقطوع لتحت عشان العدد × السعر × (1 − الخصم) مايقلّش عن العدد × التكلفة، فنص القرش
--    بيتقرّب لفوق زي العدد × التكلفة بالظبط)، والإضافي صفر
create function ph.purchase_line_costs(p jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  l       jsonb;
  v_out   jsonb := '[]'::jsonb;
  v_cost  numeric;
  v_price numeric;
  it      ph.items;
begin
  if not exists (select 1 from jsonb_array_elements(coalesce(p -> 'lines', '[]'::jsonb)) x where x.value ? 'cost') then return p; end if;
  for l in select value from jsonb_array_elements(p -> 'lines') loop
    if not (l ? 'cost') then v_out := v_out || l; continue; end if;
    select * into it from ph.items where id = (l ->> 'item_id')::bigint;
    if not found then v_out := v_out || l; continue; end if;   -- _core بيقول «صنف مش موجود»
    begin
      v_cost := (l ->> 'cost')::numeric;
    exception when others then
      raise exception 'التكلفة في % رقم بس', it.name_en;
    end;
    if v_cost is null or v_cost < 0 then raise exception 'تكلفة غلط في %', it.name_en; end if;
    -- نفس السعر اللي _core هيحسب بيه: الجديد مع set_price، وإلا سعر الكارت (و_core بيرفض لو الشاشة شافت غيره)
    v_price := case when coalesce((l ->> 'set_price')::boolean, false) then (l ->> 'price')::numeric
                    else coalesce(it.public_price, (l ->> 'price')::numeric) end;
    if v_price is null or v_price <= 0 then v_out := v_out || l; continue; end if;   -- _core بيقول «مالوش سعر بيع»
    if v_cost > v_price then
      raise exception 'سعر تكلفة % (%) أعلى من سعر بيعه (%): عدّل سعر البيع الأول (I أو «تعديل سعر البيع»)', it.name_en, v_cost, v_price;
    end if;
    -- مقطوع لـ 23 رقم ومكتوب بـ 25: _core بيقسم على 100 بنفس عدد الأرقام، فالقسمة بتطلع بالظبط من غير تقريب لفوق
    v_out := v_out || (l || jsonb_build_object('disc', trunc(100 - (100 * v_cost)::numeric(60, 30) / v_price, 23)::numeric(60, 25), 'disc2', 0));
  end loop;
  return jsonb_set(p, '{lines}', v_out);
end $$;
revoke all on function ph.purchase_line_costs(jsonb) from public, anon, authenticated;
comment on function ph.purchase_line_costs(jsonb) is '«بحساب سعر التكلفة لكل صنف»: السطر اللي فيه "cost" (تكلفة العلبة) بيتحول لخصم يطلّع نفس التكلفة بالظبط قبل ph.save_purchase_core / ph.edit_purchase_core';

-- «نوع الفاتورة» مع رقم التشغيلة والمنشأة والخصم والتكاليف دلوقتي (عشان السجل)
create or replace function ph.purchase_extras_state(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ref2', (select x.ref2 from ph.purchase_extras x where x.invoice_id = p_id),
    'extra_discount', coalesce((select x.extra_discount from ph.purchase_extras x where x.invoice_id = p_id), 0),
    'extra_charge', coalesce((select x.extra_charge from ph.purchase_extras x where x.invoice_id = p_id), 0),
    'cost_mode', coalesce((select x.cost_mode from ph.purchase_extras x where x.invoice_id = p_id), false),
    'patches', coalesce((select jsonb_object_agg(pp.line_id::text, pp.patch_no)
                         from ph.purchase_line_patch pp join ph.purchase_invoice_lines l on l.id = pp.line_id where l.invoice_id = p_id), '{}'::jsonb))
$$;
revoke all on function ph.purchase_extras_state(bigint) from public, anon, authenticated;

-- نفس 202612109800 + "cost_mode" (الطلب من غيره = زي ما هو)
create or replace function ph.write_purchase_extras(p_id bigint, p jsonb, p_after bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_new   bigint[];
  v_i     integer := 0;
  l       jsonb;
  v_lid   bigint;
  v_patch text;
  v_name  text;
  v_old   ph.purchase_extras;
  v_ref2  text;
  v_xd    numeric;
  v_xc    numeric;
  v_cm    boolean;
begin
  select coalesce(array_agg(x.id order by x.id), '{}') into v_new
  from ph.purchase_invoice_lines x where x.invoice_id = p_id and x.id > coalesce(p_after, 0);
  for l in select value from jsonb_array_elements(coalesce(p -> 'lines', '[]'::jsonb)) loop
    v_lid := nullif(l ->> 'line_id', '')::bigint;
    if v_lid is null or p_after is null then
      v_i := v_i + 1;
      if v_i > cardinality(v_new) then raise exception 'سطور الفاتورة مش مظبوطة مع رقم التشغيلة: احفظ تاني'; end if;
      v_lid := v_new[v_i];
    end if;
    if not (l ? 'patch') then continue; end if;
    select i.name_en into v_name from ph.purchase_invoice_lines x join ph.items i on i.id = x.item_id where x.id = v_lid and x.invoice_id = p_id;
    if not found then continue; end if;          -- سطر اترجع بإشعار واتشال من الطلب: زي ما هو
    v_patch := nullif(btrim(coalesce(l ->> 'patch', '')), '');
    if char_length(v_patch) > 25 then raise exception 'رقم التشغيلة في % طويل: أقصاه 25 حرف', v_name; end if;
    if v_patch is null then
      delete from ph.purchase_line_patch where line_id = v_lid;
    else
      insert into ph.purchase_line_patch (line_id, patch_no) values (v_lid, v_patch)
      on conflict (line_id) do update set patch_no = excluded.patch_no;
    end if;
  end loop;
  if v_i <> cardinality(v_new) then raise exception 'سطور الفاتورة مش مظبوطة مع رقم التشغيلة: احفظ تاني'; end if;

  select * into v_old from ph.purchase_extras x where x.invoice_id = p_id;
  v_ref2 := case when p ? 'ref2' then nullif(btrim(coalesce(p ->> 'ref2', '')), '') else v_old.ref2 end;
  if char_length(v_ref2) > 100 then raise exception 'رقم المنشأة طويل: أقصاه 100 حرف'; end if;
  begin
    v_xd := case when p ? 'extra_discount' then round(coalesce(nullif(p ->> 'extra_discount', '')::numeric, 0), 2) else coalesce(v_old.extra_discount, 0) end;
    v_xc := case when p ? 'extra_charge' then round(coalesce(nullif(p ->> 'extra_charge', '')::numeric, 0), 2) else coalesce(v_old.extra_charge, 0) end;
    v_cm := case when p ? 'cost_mode' then coalesce(nullif(p ->> 'cost_mode', '')::boolean, false) else coalesce(v_old.cost_mode, false) end;
  exception when others then
    raise exception 'الخصم الإضافي والتكاليف الإضافية أرقام بس، ونوع الفاتورة صح أو غلط';
  end;
  if v_xd < 0 then raise exception 'الخصم الإضافي بالسالب'; end if;
  if v_xc < 0 then raise exception 'التكاليف الإضافية بالسالب'; end if;
  if v_ref2 is null and v_xd = 0 and v_xc = 0 and not v_cm then
    delete from ph.purchase_extras where invoice_id = p_id;
  else
    insert into ph.purchase_extras (invoice_id, ref2, extra_discount, extra_charge, cost_mode) values (p_id, v_ref2, v_xd, v_xc, v_cm)
    on conflict (invoice_id) do update set ref2 = excluded.ref2, extra_discount = excluded.extra_discount, extra_charge = excluded.extra_charge,
                                           cost_mode = excluded.cost_mode;
  end if;
  return jsonb_build_object('ref2', v_ref2, 'extra_discount', v_xd, 'extra_charge', v_xc, 'cost_mode', v_cm);
end $$;
revoke all on function ph.write_purchase_extras(bigint, jsonb, bigint) from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- الحفظ والتعديل: نفس 202612109800، والسطور بـ"cost" بتتحول لخصم قبل _core
create or replace function ph.save_purchase(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v    jsonb;
  v_id bigint;
begin
  v := ph.save_purchase_core(ph.purchase_line_costs(p));
  v_id := (v ->> 'purchase_id')::bigint;
  if coalesce((v ->> 'repeat')::boolean, false) then   -- نفس الفاتورة اتبعتت قبل كده: اتكتب ساعتها
    return v || coalesce((select jsonb_build_object('vat_total', pv.vat_total, 'one_pct_value', pv.one_pct_value)
                          from ph.purchase_vat pv where pv.invoice_id = v_id), '{}'::jsonb)
             || coalesce((select jsonb_build_object('ref2', x.ref2, 'extra_discount', x.extra_discount, 'extra_charge', x.extra_charge, 'cost_mode', x.cost_mode)
                          from ph.purchase_extras x where x.invoice_id = v_id), '{}'::jsonb);
  end if;
  return v || ph.write_purchase_vat(v_id, p, null) || ph.write_purchase_extras(v_id, p, null);
end $$;
comment on function ph.save_purchase(jsonb) is 'حفظ فاتورة مشتريات: ph.save_purchase_core (الفاتورة نفسها، والسطر بتكلفته يتحول لخصم بـ ph.purchase_line_costs) وبعدها ضريبة القيمة المضافة ورقم التشغيلة والمنشأة والخصم والتكاليف الإضافية ونوع الفاتورة. التعديل في الحفظ نفسه يتعمل في _core';

create or replace function ph.edit_purchase(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     bigint := (p ->> 'purchase_id')::bigint;
  v_after  bigint;
  v_before jsonb;
  v_old    jsonb;
  v_new    jsonb;
  v_xold   jsonb;
  v_xnew   jsonb;
  v_ch     jsonb := '[]'::jsonb;
  v_same   boolean;
  v        jsonb;
  w        jsonb;
  x        jsonb;
  v_uuid   uuid := (p ->> 'client_uuid')::uuid;
begin
  if v_uuid is not null and exists (select 1 from ph.purchase_edits e where e.client_uuid = v_uuid) then
    return ph.edit_purchase_core(p);                  -- اتسجل قبل كده (النت قطع): زي ما رجع
  end if;
  select coalesce(max(l.id), 0) into v_after from ph.purchase_invoice_lines l where l.invoice_id = v_id;
  v_old := ph.purchase_vat_state(v_id);
  v_xold := ph.purchase_extras_state(v_id);
  v_before := ph.purchase_edit_load(v_id);            -- بيرفض زي التعديل نفسه لو الفاتورة ماتتعدلش
  v := ph.edit_purchase_core(ph.purchase_line_costs(p));
  if coalesce((v ->> 'repeat')::boolean, false) then return v; end if;
  w := ph.write_purchase_vat(v_id, p, v_after);
  x := ph.write_purchase_extras(v_id, p, v_after);
  v_new := ph.purchase_vat_state(v_id);
  v_xnew := ph.purchase_extras_state(v_id);
  v_same := coalesce((v ->> 'unchanged')::boolean, false);
  if v_same and v_new is distinct from v_old then
    v_ch := v_ch || jsonb_build_object('kind', 'vat', 'before', v_old, 'after', v_new);
  end if;
  if v_xnew is distinct from v_xold then
    v_ch := v_ch || jsonb_build_object('kind', 'extras', 'before', v_xold, 'after', v_xnew);
  end if;
  if jsonb_array_length(v_ch) > 0 then
    -- الفاتورة نفسها ماتغيرتش: ده تعديلها (برقم الطلب)؛ اتغيرت: سطر تاني في السجل للإضافات
    insert into ph.purchase_edits (purchase_id, client_uuid, old_total, new_total, changes, before)
    values (v_id, case when v_same then v_uuid end, (v ->> 'total')::numeric, (v ->> 'total')::numeric, v_ch, v_before);
    v := v || jsonb_build_object('unchanged', false, 'changes', case when v_same then 0 else coalesce((v ->> 'changes')::integer, 0) end + jsonb_array_length(v_ch));
  end if;
  return v || w || x;
end $$;
comment on function ph.edit_purchase(jsonb) is '«تعديل» فاتورة مشتريات: ph.edit_purchase_core (الفاتورة نفسها، والسطر بتكلفته يتحول لخصم بـ ph.purchase_line_costs) وبعدها ضريبة القيمة المضافة ورقم التشغيلة والمنشأة والخصم والتكاليف الإضافية ونوع الفاتورة. التعديل في التعديل نفسه يتعمل في _core';

-- الفاتورة بسطورها لشاشة الشرا (وضع التعديل): نفس 202612109800 + «نوع الفاتورة» وتكلفة العلبة بالظبط (cost_exact) لكل سطر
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
                                                                  'cost_exact', round(pl.cost_total / nullif(pl.packs, 0), 12))
                                        || ph.packs_split((t.x ->> 'packs')::numeric, (t.x ->> 'parts')::integer) order by t.o)
                       from jsonb_array_elements(v -> 'lines') with ordinality as t(x, o)
                       left join ph.purchase_invoice_lines pl on pl.id = (t.x ->> 'line_id')::bigint
                       left join ph.purchase_line_vat lv on lv.line_id = (t.x ->> 'line_id')::bigint
                       left join ph.purchase_line_patch pp on pp.line_id = (t.x ->> 'line_id')::bigint), '[]'::jsonb));
end $$;
comment on function ph.purchase_edit_load(bigint) is '«تعديل» فاتورة مشتريات: ph.purchase_edit_load_core ومعاها ضريبة كل سطر و«1% ضريبة»، والكمية علب + «أجزاء»، ورقم التشغيلة، ورقم المنشأة والخصم والتكاليف الإضافية، و«نوع الفاتورة» وتكلفة العلبة بالظبط';

-- الفاتورة المحفوظة في «بحث» (F3): نفس 202612109800 + «نوع الفاتورة»
create or replace function ph.purchase_view(p_kind text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v    jsonb := ph.purchase_view_core(p_kind, p_id);
  v_pv ph.purchase_vat;
  x    ph.purchase_extras;
begin
  if v is null or p_kind <> 'purchase' then return v; end if;
  select * into v_pv from ph.purchase_vat pv where pv.invoice_id = p_id;
  select * into x from ph.purchase_extras e where e.invoice_id = p_id;
  return v || jsonb_build_object(
    'vat_total', coalesce(v_pv.vat_total, 0), 'one_pct_value', coalesce(v_pv.one_pct_value, 0),
    'total_taxless', (v ->> 'total')::numeric - coalesce(v_pv.vat_total, 0) + coalesce(v_pv.one_pct_value, 0),
    'ref2', x.ref2, 'extra_discount', coalesce(x.extra_discount, 0), 'extra_charge', coalesce(x.extra_charge, 0),
    'cost_mode', coalesce(x.cost_mode, false),
    'lines', coalesce((
      select jsonb_agg(t.x || jsonb_build_object('tax', coalesce(lv.tax, 0), 'patch', pp.patch_no, 'parts', greatest(it.pack_parts, 1), 'unit_name', it.unit_name)
                           || ph.packs_split(k.packs, greatest(it.pack_parts, 1)) order by t.o)
      from jsonb_array_elements(v -> 'lines') with ordinality as t(x, o)
      left join (select l.id, l.packs, row_number() over (order by l.id) as o from ph.purchase_invoice_lines l where l.invoice_id = p_id) k on k.o = t.o
      left join ph.items it on it.id = (t.x ->> 'code')::bigint
      left join ph.purchase_line_vat lv on lv.line_id = k.id
      left join ph.purchase_line_patch pp on pp.line_id = k.id), '[]'::jsonb));
end $$;
comment on function ph.purchase_view(text, bigint) is 'الفاتورة المحفوظة (ph.purchase_view_core) ومعاها ضريبة كل سطر و«الاجمالى بدون ضرائب»، والكمية علب + «أجزاء»، ورقم التشغيلة، ورقم المنشأة والخصم والتكاليف الإضافية، و«نوع الفاتورة»';

-- -----------------------------------------------------------------------------------------------------
-- 2) الصنف في الشرا: نسبة ضريبته (202612109600) ونسبة الخصم والإضافى في كارته («تعديل سعر البيع مع الحفاظ على نسبة الخصم»)
create or replace function ph.purchase_item(q text, p_supplier integer default null, p_location smallint default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select x.v || jsonb_build_object('vat_pct', coalesce((select t.pct from ph.items i join ph.vat_types t on t.id = i.vat_id
                                                        where i.id = (x.v ->> 'id')::bigint and t.active and t.on_purchases), 0),
                                   'card_disc', (select i.buy_discount from ph.items i where i.id = (x.v ->> 'id')::bigint),
                                   'card_disc2', (select i.buy_extra_discount from ph.items i where i.id = (x.v ->> 'id')::bigint))
  from (select ph.purchase_item_core(q, p_supplier, p_location) as v) x
  where x.v is not null
$$;
comment on function ph.purchase_item(text, integer, smallint) is 'الصنف في شاشة الشرا (ph.purchase_item_core) ومعاه نسبة ضريبة القيمة المضافة (vat_pct) ونسبة الخصم والإضافى في الكارت (card_disc / card_disc2)';

-- -----------------------------------------------------------------------------------------------------
-- 4) النقل من فارما فلاي: نفس 202612109800 + «نوع الفاتورة» (InvoiceType = 1 = بحساب سعر التكلفة)
create or replace function ph.import_purchase_extras() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;

  -- السطر: نفس الفاتورة والصنف والتكلفة والصلاحية، وبالترتيب لو اتكرر (زي ph.import_vat)
  with s as (
    select h.legacy_no, l.item_code, round(l.cost_total, 2) as cost, l.expiry, left(btrim(l.patch_no), 25) as patch_no,
           row_number() over (partition by l.doc_key, l.item_code, round(l.cost_total, 2), l.expiry order by l.line_no) as k
    from stage.purchase_lines l join stage.purchases h on h.doc_key = l.doc_key
    where not h.is_return and l.packs > 0 and l.cost_total >= 0
  ), d as (
    select x.id, i.legacy_no, x.item_id, x.cost_total, x.expiry,
           row_number() over (partition by x.invoice_id, x.item_id, x.cost_total, x.expiry order by x.id) as k
    from ph.purchase_invoice_lines x join ph.purchase_invoices i on i.id = x.invoice_id
    where i.source = 'pharmafly'
  )
  insert into ph.purchase_line_patch (line_id, patch_no)
  select d.id, s.patch_no
  from s join d on d.legacy_no = s.legacy_no and d.item_id = s.item_code and d.cost_total = s.cost
                 and d.expiry is not distinct from s.expiry and d.k = s.k
  where nullif(s.patch_no, '') is not null
  on conflict (line_id) do update set patch_no = excluded.patch_no;

  insert into ph.purchase_extras (invoice_id, ref2, extra_discount, extra_charge, cost_mode)
  select i.id, nullif(left(btrim(s.ref2), 100), ''),
         round(least(greatest(coalesce(s.extra_discount, 0), 0), 1e9), 2), round(least(greatest(coalesce(s.extra_charge, 0), 0), 1e9), 2),
         coalesce(s.invoice_type, 0) = 1
  from stage.purchases s join ph.purchase_invoices i on i.legacy_no = s.legacy_no and i.source = 'pharmafly'
  where not s.is_return and (nullif(btrim(s.ref2), '') is not null or coalesce(s.extra_discount, 0) >= 0.005 or coalesce(s.extra_charge, 0) >= 0.005
                             or coalesce(s.invoice_type, 0) = 1)
  on conflict (invoice_id) do update set ref2 = excluded.ref2, extra_discount = excluded.extra_discount, extra_charge = excluded.extra_charge,
                                         cost_mode = excluded.cost_mode;

  select jsonb_build_object('patches', (select count(*) from ph.purchase_line_patch),
                            'ref2', (select count(*) from ph.purchase_extras where ref2 is not null),
                            'extra_discount', (select count(*) from ph.purchase_extras where extra_discount > 0),
                            'extra_charge', (select count(*) from ph.purchase_extras where extra_charge > 0),
                            'cost_mode', (select count(*) from ph.purchase_extras where cost_mode)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('purchase_extras', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_purchase_extras() from public, anon, authenticated;

revoke all on function ph.save_purchase(jsonb), ph.edit_purchase(jsonb), ph.purchase_edit_load(bigint), ph.purchase_view(text, bigint),
                       ph.purchase_item(text, integer, smallint) from public, anon;
grant execute on function ph.save_purchase(jsonb), ph.edit_purchase(jsonb), ph.purchase_edit_load(bigint), ph.purchase_view(text, bigint),
                          ph.purchase_item(text, integer, smallint) to authenticated;
