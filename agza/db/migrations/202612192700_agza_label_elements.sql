-- 202612192700_agza_label_elements — عناصر اللاصقة الناقصة من فارما فلاي (2026-12-19): 18 رقم الباركود، 19 سعر القطعة،
-- 20 ملاحظات الصنف، 21 فئة التصنيف. بيانات الحقيبة بقى فيها القطع والملاحظات والتصنيف، والحفظ بيقبل الأنواع الجديدة.
-- الرجوع: نفس الدالتين من 202612108300_agza_cheque_designs.

create or replace function ph.labels_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return jsonb_build_object(
    'pharmacy', (select s.pharmacy_name from ph.settings s where s.id = 1),
    'designs', ph.label_designs_json(),
    'bag', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'item_id', b.item_id, 'name', i.name_en,
                 'expiry', to_char(b.expiry, 'YYYY-MM'), 'packs', b.packs, 'price', b.price, 'vendor', b.vendor, 'src', b.src, 'parts', i.pack_parts, 'notes', i.notes, 'cat', c.name_ar,
                 'barcode', coalesce((select bc.barcode from ph.item_barcodes bc where bc.item_id = b.item_id
                                      order by (bc.barcode ~ '^[0-9]{8,14}$') desc, length(bc.barcode) desc, bc.barcode limit 1), b.item_id::text))
                 order by b.id) from ph.labels_bag b join ph.items i on i.id = b.item_id
                 left join ph.categories c on c.id = i.category_id), '[]'::jsonb));
end $$;

create or replace function ph.save_label_design(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id   integer := nullif(p ->> 'id', '')::integer;
  d      ph.label_designs;
  v_kind text;
  v_noun text;
  v_name text;
  v_num  numeric;
  k      text;
  e      jsonb;
  v_els  jsonb := '[]'::jsonb;
  v_t    integer;
  v_seen integer[] := '{}';
  v_ex   text;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_id is not null then
    select * into d from ph.label_designs x where x.id = v_id for update;
    if not found then raise exception 'التصميم ده مش موجود'; end if;
    v_kind := d.kind;
  else
    v_kind := coalesce(nullif(p ->> 'kind', ''), 'label');
    if v_kind not in ('label', 'cheque') then raise exception 'نوع التصميم مش معروف'; end if;
  end if;
  v_noun := case when v_kind = 'cheque' then 'الشيك' else 'اللاصق' end;

  if v_id is null or p ? 'name' then
    v_name := left(btrim(coalesce(p ->> 'name', '')), 60);
    if v_name = '' then raise exception 'لم تدخل اسم مناسب'; end if;
    if exists (select 1 from ph.label_designs x where x.kind = v_kind and lower(x.name) = lower(v_name) and x.id is distinct from v_id) then
      raise exception 'تم استخدام هذا الاسم من قبل يجب ادخال اسم جديد';
    end if;
    foreach k in array array['page_w', 'page_h', 'label_w', 'label_h', 'cols', 'rows', 'left_margin', 'top_margin', 'h_gap', 'v_gap'] loop
      begin
        v_num := (p ->> k)::numeric;
      exception when others then v_num := null;
      end;
      if v_num is null or v_num < 0 or v_num > 100 then raise exception 'يجب ادخال قيمة رقمية فى هذا المجال'; end if;
      if k in ('page_w', 'page_h', 'label_w', 'label_h') and v_num = 0 then raise exception 'يجب ادخال قيمة رقمية فى هذا المجال'; end if;
    end loop;
    if (p ->> 'cols')::numeric not between 1 and 6 or (p ->> 'cols')::numeric <> floor((p ->> 'cols')::numeric) then raise exception 'عدد الأعمدة من 1 لـ 6'; end if;
    if (p ->> 'rows')::numeric not between 1 and 20 or (p ->> 'rows')::numeric <> floor((p ->> 'rows')::numeric) then raise exception 'عدد الصفوف من 1 لـ 20'; end if;
    if (p ->> 'label_w')::numeric > (p ->> 'page_w')::numeric then
      raise exception '%', case when v_kind = 'cheque' then 'عرض الشيك اكبر من عرض الصفحة' else 'عرض اللاصق اكبر من عرض الصفحة' end;
    end if;
    if (p ->> 'label_h')::numeric > (p ->> 'page_h')::numeric then
      raise exception '%', case when v_kind = 'cheque' then 'طول الشيك اكبر من طول الصفحة' else 'طول اللاصق اكبر من طول الصفحة' end;
    end if;
    if v_id is null then
      insert into ph.label_designs (kind, name, page_w, page_h, label_w, label_h, cols, rows, left_margin, top_margin, h_gap, v_gap)
      values (v_kind, v_name, (p ->> 'page_w')::numeric, (p ->> 'page_h')::numeric, (p ->> 'label_w')::numeric, (p ->> 'label_h')::numeric,
              (p ->> 'cols')::smallint, (p ->> 'rows')::smallint, (p ->> 'left_margin')::numeric, (p ->> 'top_margin')::numeric,
              (p ->> 'h_gap')::numeric, (p ->> 'v_gap')::numeric)
      returning * into d;
      -- أول تصميم من نوعه بيبقى الافتراضى
      if not exists (select 1 from ph.label_designs x where x.kind = v_kind and x.is_default) then
        update ph.label_designs x set is_default = true where x.id = d.id returning * into d;
      end if;
    else
      update ph.label_designs x set name = v_name, page_w = (p ->> 'page_w')::numeric, page_h = (p ->> 'page_h')::numeric,
        label_w = (p ->> 'label_w')::numeric, label_h = (p ->> 'label_h')::numeric, cols = (p ->> 'cols')::smallint, rows = (p ->> 'rows')::smallint,
        left_margin = (p ->> 'left_margin')::numeric, top_margin = (p ->> 'top_margin')::numeric, h_gap = (p ->> 'h_gap')::numeric, v_gap = (p ->> 'v_gap')::numeric
      where x.id = d.id returning * into d;
    end if;
  end if;

  if p ? 'elements' then
    if jsonb_typeof(p -> 'elements') <> 'array' then raise exception 'عناصر % مش مبعوتة', v_noun; end if;
    if jsonb_array_length(p -> 'elements') > 16 then raise exception 'العناصر كتير قوي'; end if;
    for e in select * from jsonb_array_elements(p -> 'elements') loop
      begin
        v_t := (e ->> 'type')::integer;
      exception when others then v_t := null;
      end;
      if v_t is null or not (case when v_kind = 'cheque' then v_t = 2 or v_t between 7 and 17 else v_t between 0 and 11 or v_t between 18 and 21 end) then
        raise exception 'نوع العنصر مش معروف';
      end if;
      if v_t = any (v_seen) then raise exception 'العنصر ده موجود في % قبل كده', v_noun; end if;
      v_seen := v_seen || v_t;
      v_ex := left(btrim(coalesce(e ->> 'example', '')), 60);
      if v_t between 7 and 11 and v_ex = '' then raise exception 'يجب ادخال قيمة فى عينة البيانات'; end if;
      foreach k in array array['x', 'y', 'size', 'angle'] loop
        begin
          v_num := (e ->> k)::numeric;
        exception when others then v_num := null;
        end;
        if v_num is null then raise exception 'يجب ادخال قيمة رقمية فى هذا المجال'; end if;
      end loop;
      if (e ->> 'x')::numeric not between 0 and d.label_w or (e ->> 'y')::numeric not between 0 and d.label_h then
        raise exception 'مكان العنصر بره % (العرض % والطول % سم)', v_noun, d.label_w, d.label_h;
      end if;
      if (e ->> 'size')::numeric not between 1 and 72 then raise exception 'حجم الخط من 1 لـ 72'; end if;
      if (e ->> 'angle')::numeric not between -360 and 360 then raise exception 'زاوية الميل من -360 لـ 360'; end if;
      if coalesce(e ->> 'align', '0') not in ('0', '1', '2') then raise exception 'المحاذاة لليسار أو للوسط أو لليمين'; end if;
      v_els := v_els || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('type', v_t,
        'x', round((e ->> 'x')::numeric, 2), 'y', round((e ->> 'y')::numeric, 3), 'size', round((e ->> 'size')::numeric, 1),
        'bold', coalesce((e ->> 'bold')::boolean, false), 'align', coalesce((e ->> 'align')::integer, 0), 'angle', round((e ->> 'angle')::numeric),
        'example', nullif(v_ex, ''))));
    end loop;
    update ph.label_designs x set elements = v_els where x.id = d.id returning * into d;
  end if;
  return jsonb_build_object('id', d.id, 'designs', case when v_kind = 'cheque' then ph.cheque_designs_json() else ph.label_designs_json() end);
end $$;
