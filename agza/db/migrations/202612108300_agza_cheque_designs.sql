-- 202612108300_agza_cheque_designs — أجزا (2026-12-10): «تصميم شيكات» (ملفات) و«طباعة الشيك» (شاشة «الشيكات») زي فارما فلاي
--   (CheckDesign جنب LabelDesign، و«تصميم شيكات» نفس مصمم اللواصق: «انت تحاول تحميل تصميم شيك فى تصاميم اللواصق»).
--   التصميمات في نفس جدول اللواصق بنوع (kind = 'cheque')، والشيك صفحة واحدة: عرض وطول الشيك، والمسافة بالأعلى وعاليسار لظبط الطابعة.
--   أنواع عناصر الشيك: 12 تاريخ الاستحقاق، 13 اسم المستفيد، 14 المبلغ رقما، 15 المبلغ كتابة («فقط … جنيه لا غير» زي فارما فلاي)،
--   16 رقم الشيك، 17 البيان؛ ومعاهم 2 اسم الصيدلية و7..11 رسالة ثابتة. اللواصق زي ما هي (0..11).
--   لمستنا: تصميم جاهز «شيك (17.5 × 8 سم)» افتراضى، والمعاينة قبل الطباعة.
-- الرجوع: drop function ph.cheque_designs_json(), ph.cheque_designs_data(); delete from ph.label_designs where kind = 'cheque';
--   drop index ph.label_designs_one_default_kind, ph.label_designs_kind_name; alter table ph.label_designs drop column kind;
--   create unique index label_designs_one_default on ph.label_designs (is_default) where is_default; alter table ph.label_designs add unique (name);
--   ودوال 202612107500 و202612094000 (labels_data) تاني؛ وmenu_rpcs بـ '{labeldesign}'.

alter table ph.label_designs add column kind text not null default 'label' check (kind in ('label', 'cheque'));
drop index ph.label_designs_one_default;
create unique index label_designs_one_default_kind on ph.label_designs (kind) where is_default;
alter table ph.label_designs drop constraint label_designs_name_key;
create unique index label_designs_kind_name on ph.label_designs (kind, lower(name));

insert into ph.label_designs (kind, name, is_default, page_w, page_h, label_w, label_h, cols, rows, left_margin, top_margin, elements) values
 ('cheque', 'شيك (17.5 × 8 سم)', true, 17.5, 8, 17.5, 8, 1, 1, 0, 0,
  '[{"type":12,"x":12.6,"y":0.9,"size":11,"bold":true,"align":0,"angle":0},{"type":13,"x":15.6,"y":2.3,"size":12,"bold":true,"align":2,"angle":0},
    {"type":15,"x":15.6,"y":3.3,"size":10,"bold":true,"align":2,"angle":0},{"type":14,"x":12.4,"y":4.4,"size":12,"bold":true,"align":0,"angle":0}]');

create or replace function ph.label_designs_json() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'default', d.is_default,
           'page_w', d.page_w, 'page_h', d.page_h, 'label_w', d.label_w, 'label_h', d.label_h, 'cols', d.cols, 'rows', d.rows,
           'left_margin', d.left_margin, 'top_margin', d.top_margin, 'h_gap', d.h_gap, 'v_gap', d.v_gap, 'elements', d.elements)
           order by d.id), '[]'::jsonb)
  from ph.label_designs d where d.kind = 'label'
$$;

create function ph.cheque_designs_json() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'default', d.is_default, 'kind', d.kind,
           'page_w', d.page_w, 'page_h', d.page_h, 'label_w', d.label_w, 'label_h', d.label_h, 'cols', d.cols, 'rows', d.rows,
           'left_margin', d.left_margin, 'top_margin', d.top_margin, 'h_gap', d.h_gap, 'v_gap', d.v_gap, 'elements', d.elements)
           order by d.id), '[]'::jsonb)
  from ph.label_designs d where d.kind = 'cheque'
$$;
revoke all on function ph.cheque_designs_json() from public, anon, authenticated;

-- «تصميم شيكات» و«طباعة الشيك»: اسم الصيدلية + تصميمات الشيكات
create function ph.cheque_designs_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return jsonb_build_object('pharmacy', (select s.pharmacy_name from ph.settings s where s.id = 1), 'designs', ph.cheque_designs_json());
end $$;
revoke all on function ph.cheque_designs_data() from public, anon;
grant execute on function ph.cheque_designs_data() to authenticated;

-- «طباعة لواصق» بتشوف اللواصق بس
create or replace function ph.labels_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return jsonb_build_object(
    'pharmacy', (select s.pharmacy_name from ph.settings s where s.id = 1),
    'designs', ph.label_designs_json(),
    'bag', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'item_id', b.item_id, 'name', i.name_en,
                 'expiry', to_char(b.expiry, 'YYYY-MM'), 'packs', b.packs, 'price', b.price, 'vendor', b.vendor, 'src', b.src,
                 'barcode', coalesce((select bc.barcode from ph.item_barcodes bc where bc.item_id = b.item_id
                                      order by (bc.barcode ~ '^[0-9]{8,14}$') desc, length(bc.barcode) desc, bc.barcode limit 1), b.item_id::text))
                 order by b.id) from ph.labels_bag b join ph.items i on i.id = b.item_id), '[]'::jsonb));
end $$;

-- {"kind": "cheque" (جديد بس)، "id", "name", "page_w", …, "elements": [...]}: نفس اللاصق، والشيك بأنواع عناصره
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
      if v_t is null or not (case when v_kind = 'cheque' then v_t = 2 or v_t between 7 and 17 else v_t between 0 and 11 end) then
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

create or replace function ph.label_design_default(p_id integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d ph.label_designs;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into d from ph.label_designs x where x.id = p_id;
  if not found then raise exception 'التصميم ده مش موجود'; end if;
  update ph.label_designs x set is_default = false where x.kind = d.kind and x.is_default and x.id <> p_id;
  update ph.label_designs x set is_default = true where x.id = p_id;
  return jsonb_build_object('id', p_id, 'designs', case when d.kind = 'cheque' then ph.cheque_designs_json() else ph.label_designs_json() end);
end $$;

create or replace function ph.delete_label_design(p_id integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d ph.label_designs; v_noun text;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into d from ph.label_designs x where x.id = p_id for update;
  if not found then raise exception 'التصميم ده مش موجود'; end if;
  v_noun := case when d.kind = 'cheque' then 'الشيك' else 'اللاصق' end;
  if d.is_default then
    raise exception 'انت تقوم بمسح % الافتراضى: اختار % تاني «افتراضى» الأول', v_noun, case when d.kind = 'cheque' then 'تصميم' else 'لاصق' end;
  end if;
  if (select count(*) from ph.label_designs x where x.kind = d.kind) <= 1 then raise exception 'لازم يفضل تصميم واحد على الأقل'; end if;
  delete from ph.label_designs x where x.id = d.id;
  return jsonb_build_object('id', null, 'designs', case when d.kind = 'cheque' then ph.cheque_designs_json() else ph.label_designs_json() end);
end $$;

comment on function ph.save_label_design(jsonb) is '«تصميم لواصق» و«تصميم شيكات»: بيانات اللاصق / الشيك وعناصره زي فارما فلاي';
update ph.menu_rpcs set keys = '{labeldesign,chequedesign}' where path in ('rpc/save_label_design', 'rpc/label_design_default', 'rpc/delete_label_design');
insert into ph.menu_rpcs (path, keys) values ('rpc/cheque_designs_data', '{checks,chequedesign}');
