-- 202612107500_agza_label_designer — أجزا (2026-12-10): «تصميم لواصق» (ملفات) زي شاشة فارما فلاي frmLabelDesigner.
--   القايمة: التصميمات و«(الافتراضى)». الأزرار: اضافة / تعديل (شباك بيانات اللاصق frmLabelDefinition: اسم اللاصق، العرض، الطول،
--   عدد الأعمدة والصفوف، بين الأعمدة والصفوف، المسافة بالأعلى وعاليسار، عرض وطول الصفحة) · حذف · افتراضى ·
--   العناصر (frmLabelElements: النوع، X و Y، لليسار / للوسط / لليمين، سميك، حجم الخط، زاوية الميل، عينة بيانات للعنصر) · تحميل · حفظ.
--   رسايل فارما فلاي بحروفها: «لم تدخل اسم مناسب»، «تم استخدام هذا الاسم من قبل يجب ادخال اسم جديد»، «عرض اللاصق اكبر من عرض الصفحة»،
--   «طول اللاصق اكبر من طول الصفحة»، «يجب ادخال قيمة فى عينة البيانات»، «انت تقوم بمسح اللاصق الافتراضى».
--   أنواع العناصر زي فارما فلاي (LabelItems.ItemType): 0 اسم الصنف، 1 الباركود، 2 اسم الصيدلية، 3 السعر، 4 المورد، 5 الصلاحية، 6 كود الصنف،
--   7..11 رسالة ثابتة (CustomMSG1..5: الكلام نفسه في «عينة البيانات»). كل نوع مرة واحدة في اللاصق (فارما فلاي بيمسح العنصر بنوعه).
--   الوحدات بالسنتي (x / y من أول اللاصقة)، حجم الخط بالـpt، align 0 لليسار، 1 للوسط، 2 لليمين، angle بالدرجات.
--   للمالك والمشرف (فارما فلاي: ملفات).
-- الرجوع: drop function ph.label_designs_json(), ph.save_label_design(jsonb), ph.label_design_default(integer), ph.delete_label_design(integer);
--   delete from ph.menu_rpcs where path in ('rpc/save_label_design', 'rpc/label_design_default', 'rpc/delete_label_design').

create function ph.label_designs_json() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'default', d.is_default,
           'page_w', d.page_w, 'page_h', d.page_h, 'label_w', d.label_w, 'label_h', d.label_h, 'cols', d.cols, 'rows', d.rows,
           'left_margin', d.left_margin, 'top_margin', d.top_margin, 'h_gap', d.h_gap, 'v_gap', d.v_gap, 'elements', d.elements)
           order by d.id), '[]'::jsonb)
  from ph.label_designs d
$$;
revoke all on function ph.label_designs_json() from public, anon, authenticated;

-- {"id": null|3, "name", "page_w", "page_h", "label_w", "label_h", "cols", "rows", "left_margin", "top_margin", "h_gap", "v_gap", "elements": [...]}
-- من غير مقاسات (تعديل العناصر بس): {"id": 3, "elements": [...]}. جديد من غير elements = لاصق فاضي.
create function ph.save_label_design(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id   integer := nullif(p ->> 'id', '')::integer;
  d      ph.label_designs;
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
    if not found then raise exception 'اللاصق ده مش موجود'; end if;
  end if;

  -- بيانات اللاصق (جديد، أو تعديل فيه الاسم)
  if v_id is null or p ? 'name' then
    v_name := left(btrim(coalesce(p ->> 'name', '')), 60);
    if v_name = '' then raise exception 'لم تدخل اسم مناسب'; end if;
    if exists (select 1 from ph.label_designs x where lower(x.name) = lower(v_name) and x.id is distinct from v_id) then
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
    if (p ->> 'label_w')::numeric > (p ->> 'page_w')::numeric then raise exception 'عرض اللاصق اكبر من عرض الصفحة'; end if;
    if (p ->> 'label_h')::numeric > (p ->> 'page_h')::numeric then raise exception 'طول اللاصق اكبر من طول الصفحة'; end if;
    if v_id is null then
      insert into ph.label_designs (name, page_w, page_h, label_w, label_h, cols, rows, left_margin, top_margin, h_gap, v_gap)
      values (v_name, (p ->> 'page_w')::numeric, (p ->> 'page_h')::numeric, (p ->> 'label_w')::numeric, (p ->> 'label_h')::numeric,
              (p ->> 'cols')::smallint, (p ->> 'rows')::smallint, (p ->> 'left_margin')::numeric, (p ->> 'top_margin')::numeric,
              (p ->> 'h_gap')::numeric, (p ->> 'v_gap')::numeric)
      returning * into d;
    else
      update ph.label_designs x set name = v_name, page_w = (p ->> 'page_w')::numeric, page_h = (p ->> 'page_h')::numeric,
        label_w = (p ->> 'label_w')::numeric, label_h = (p ->> 'label_h')::numeric, cols = (p ->> 'cols')::smallint, rows = (p ->> 'rows')::smallint,
        left_margin = (p ->> 'left_margin')::numeric, top_margin = (p ->> 'top_margin')::numeric, h_gap = (p ->> 'h_gap')::numeric, v_gap = (p ->> 'v_gap')::numeric
      where x.id = d.id returning * into d;
    end if;
  end if;

  -- العناصر
  if p ? 'elements' then
    if jsonb_typeof(p -> 'elements') <> 'array' then raise exception 'عناصر اللاصق مش مبعوتة'; end if;
    if jsonb_array_length(p -> 'elements') > 12 then raise exception 'العناصر كتير قوي'; end if;
    for e in select * from jsonb_array_elements(p -> 'elements') loop
      begin
        v_t := (e ->> 'type')::integer;
      exception when others then v_t := null;
      end;
      if v_t is null or v_t not between 0 and 11 then raise exception 'نوع العنصر مش معروف'; end if;
      if v_t = any (v_seen) then raise exception 'العنصر ده موجود في اللاصق قبل كده'; end if;
      v_seen := v_seen || v_t;
      v_ex := left(btrim(coalesce(e ->> 'example', '')), 60);
      if v_t >= 7 and v_ex = '' then raise exception 'يجب ادخال قيمة فى عينة البيانات'; end if;
      foreach k in array array['x', 'y', 'size', 'angle'] loop
        begin
          v_num := (e ->> k)::numeric;
        exception when others then v_num := null;
        end;
        if v_num is null then raise exception 'يجب ادخال قيمة رقمية فى هذا المجال'; end if;
      end loop;
      if (e ->> 'x')::numeric not between 0 and d.label_w or (e ->> 'y')::numeric not between 0 and d.label_h then
        raise exception 'مكان العنصر بره اللاصق (العرض % والطول % سم)', d.label_w, d.label_h;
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
  return jsonb_build_object('id', d.id, 'designs', ph.label_designs_json());
end $$;

-- «افتراضى»
create function ph.label_design_default(p_id integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  if not exists (select 1 from ph.label_designs x where x.id = p_id) then raise exception 'اللاصق ده مش موجود'; end if;
  update ph.label_designs x set is_default = false where x.is_default and x.id <> p_id;
  update ph.label_designs x set is_default = true where x.id = p_id;
  return jsonb_build_object('id', p_id, 'designs', ph.label_designs_json());
end $$;

-- «حذف» بعد «متأكد من مسح اللاصق». الافتراضى مايتمسحش (فارما فلاي: «انت تقوم بمسح اللاصق الافتراضى»)
create function ph.delete_label_design(p_id integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d ph.label_designs;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into d from ph.label_designs x where x.id = p_id for update;
  if not found then raise exception 'اللاصق ده مش موجود'; end if;
  if d.is_default then raise exception 'انت تقوم بمسح اللاصق الافتراضى: اختار لاصق تاني «افتراضى» الأول'; end if;
  if (select count(*) from ph.label_designs) <= 1 then raise exception 'لازم يفضل لاصق واحد على الأقل'; end if;
  delete from ph.label_designs x where x.id = d.id;
  return jsonb_build_object('id', null, 'designs', ph.label_designs_json());
end $$;

comment on function ph.save_label_design(jsonb) is '«تصميم لواصق»: بيانات اللاصق (frmLabelDefinition) وعناصره (frmLabelElements) زي فارما فلاي';
revoke all on function ph.save_label_design(jsonb), ph.label_design_default(integer), ph.delete_label_design(integer) from public, anon;
grant execute on function ph.save_label_design(jsonb), ph.label_design_default(integer), ph.delete_label_design(integer) to authenticated;
insert into ph.menu_rpcs (path, keys) values
  ('rpc/save_label_design', '{labeldesign}'), ('rpc/label_design_default', '{labeldesign}'), ('rpc/delete_label_design', '{labeldesign}');
