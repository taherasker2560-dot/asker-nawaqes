-- أجزا (2026-12-09): «حقيبة اللواصق» و«طباعة لواصق» زي فارما فلاي (LabelsBag / Labels / LabelItems، والشباك frmLabelPrint).
--   بعد حفظ فاتورة المشتريات: «ارسال الاصناف الى حقيبة اللواصق؟» ← الأصناف بتنزل في الحقيبة (العدد = العلب + البونص)،
--   وبعدين شباك «طباعة لواصق»: تصميم اللاصق، الأصناف بعدد ملصقاتها، الصف والعمود اللي يبدأ منهم، «Reversed Print»،
--   ولما يخلص «تفريغ حقيبة الملصقات؟». التصميمات الأربعة بنفس مقاسات وعناصر تصميمات فارما فلاي (بالسنتي):
--   «zebra2» (لاصقتين فوق بعض) و«عريض»، بسعر ومن غير سعر. العناصر: type 0 اسم الصنف، 1 الباركود، 2 اسم الصيدلية،
--   3 السعر، 4 رمز المورد، 5 الصلاحية MM-YY، 6 كود الصنف. x / y بالسنتي من أول اللاصقة، size بالـpt، align 1 = في النص، angle 90 = بالطول.
-- الرجوع: drop function ph.labels_data(), ph.labels_bag_add(jsonb), ph.labels_bag_set(bigint, integer), ph.labels_bag_clear(bigint[]);
--         drop table ph.labels_bag, ph.label_designs;

create table ph.label_designs (
  id          serial primary key,
  name        text not null unique check (btrim(name) <> ''),
  is_default  boolean not null default false,
  page_w      numeric(6, 2) not null check (page_w > 0),
  page_h      numeric(6, 2) not null check (page_h > 0),
  label_w     numeric(6, 2) not null check (label_w > 0),
  label_h     numeric(6, 2) not null check (label_h > 0),
  cols        smallint not null default 1 check (cols between 1 and 6),
  rows        smallint not null default 1 check (rows between 1 and 20),
  left_margin numeric(6, 2) not null default 0,
  top_margin  numeric(6, 2) not null default 0,
  h_gap       numeric(6, 2) not null default 0,
  v_gap       numeric(6, 2) not null default 0,
  elements    jsonb not null default '[]'::jsonb
);
create unique index label_designs_one_default on ph.label_designs (is_default) where is_default;

create table ph.labels_bag (
  id         bigserial primary key,
  item_id    bigint not null references ph.items (id) on delete cascade,
  expiry     date,
  packs      integer not null check (packs between 1 and 9999),
  price      numeric(12, 2),
  vendor     text,
  src        text,
  created_at timestamptz not null default now(),
  created_by uuid
);
create index labels_bag_item on ph.labels_bag (item_id);

alter table ph.label_designs enable row level security;
alter table ph.labels_bag enable row level security;
revoke all on ph.label_designs, ph.labels_bag from public, anon, authenticated;

-- نفس عناصر تصميمات فارما فلاي (اللي بالطول على الجنبين، والباركود واسم الصيدلية واسم الصنف في النص)
insert into ph.label_designs (name, is_default, page_w, page_h, label_w, label_h, cols, rows, left_margin, top_margin, elements) values
 ('zebra2', true, 4.10, 2.80, 3.80, 1.25, 1, 2, 0.20, 0,
  '[{"type":5,"x":0.4,"y":0.9,"size":6,"bold":true,"align":0,"angle":90},{"type":6,"x":0.23,"y":0.9,"size":5,"bold":true,"align":0,"angle":90},
    {"type":2,"x":0,"y":0.04,"size":7,"bold":true,"align":1,"angle":0},{"type":1,"x":0,"y":0.355,"size":12,"bold":false,"align":1,"angle":0},
    {"type":3,"x":3.3,"y":0.9,"size":6,"bold":true,"align":0,"angle":90},{"type":4,"x":3.2,"y":0.76,"size":3.5,"bold":false,"align":0,"angle":90},
    {"type":0,"x":0,"y":1.0,"size":5,"bold":true,"align":1,"angle":0}]'),
 ('zebra2-بدون سعر', false, 4.10, 2.80, 3.80, 1.25, 1, 2, 0.20, 0,
  '[{"type":5,"x":0.4,"y":0.9,"size":6,"bold":true,"align":0,"angle":90},{"type":6,"x":0.23,"y":0.9,"size":5,"bold":true,"align":0,"angle":90},
    {"type":2,"x":0,"y":0.04,"size":7,"bold":true,"align":1,"angle":0},{"type":1,"x":0,"y":0.355,"size":12,"bold":false,"align":1,"angle":0},
    {"type":4,"x":3.2,"y":0.76,"size":3.5,"bold":false,"align":0,"angle":90},
    {"type":0,"x":0,"y":1.0,"size":5,"bold":true,"align":1,"angle":0}]'),
 ('عريض', false, 4.10, 2.80, 3.80, 2.50, 1, 1, 0.20, 0,
  '[{"type":5,"x":0.6,"y":1.8,"size":6,"bold":true,"align":0,"angle":0},{"type":6,"x":0.6,"y":1.55,"size":6,"bold":true,"align":0,"angle":0},
    {"type":2,"x":0,"y":0.1,"size":8,"bold":true,"align":1,"angle":0},{"type":1,"x":0,"y":0.6,"size":12,"bold":false,"align":1,"angle":0},
    {"type":3,"x":2.3,"y":1.55,"size":8,"bold":true,"align":0,"angle":0},{"type":4,"x":2.3,"y":1.8,"size":3.5,"bold":false,"align":0,"angle":0},
    {"type":0,"x":0,"y":1.3,"size":5,"bold":true,"align":1,"angle":0}]'),
 ('عريض بدون سعر', false, 4.10, 2.80, 3.80, 2.50, 1, 1, 0.20, 0,
  '[{"type":5,"x":0.6,"y":1.8,"size":6,"bold":true,"align":0,"angle":0},{"type":6,"x":0.6,"y":1.55,"size":6,"bold":true,"align":0,"angle":0},
    {"type":2,"x":0,"y":0.1,"size":8,"bold":true,"align":1,"angle":0},{"type":1,"x":0,"y":0.6,"size":12,"bold":false,"align":1,"angle":0},
    {"type":4,"x":2.3,"y":1.8,"size":5,"bold":true,"align":0,"angle":0},
    {"type":0,"x":0,"y":1.3,"size":5,"bold":true,"align":1,"angle":0}]');

-- الشباك كله في نداء واحد: اسم الصيدلية + التصميمات + الحقيبة (الأقدم الأول، زي ما نزلت)
create function ph.labels_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return jsonb_build_object(
    'pharmacy', (select s.pharmacy_name from ph.settings s where s.id = 1),
    'designs', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'default', d.is_default,
                 'page_w', d.page_w, 'page_h', d.page_h, 'label_w', d.label_w, 'label_h', d.label_h, 'cols', d.cols, 'rows', d.rows,
                 'left_margin', d.left_margin, 'top_margin', d.top_margin, 'h_gap', d.h_gap, 'v_gap', d.v_gap, 'elements', d.elements)
                 order by d.id) from ph.label_designs d), '[]'::jsonb),
    'bag', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'item_id', b.item_id, 'name', i.name_en,
                 'expiry', to_char(b.expiry, 'YYYY-MM'), 'packs', b.packs, 'price', b.price, 'vendor', b.vendor, 'src', b.src,
                 'barcode', coalesce((select bc.barcode from ph.item_barcodes bc where bc.item_id = b.item_id
                                      order by (bc.barcode ~ '^[0-9]{8,14}$') desc, length(bc.barcode) desc, bc.barcode limit 1), b.item_id::text))
                 order by b.id) from ph.labels_bag b join ph.items i on i.id = b.item_id), '[]'::jsonb));
end $$;

-- {"src": "فاتورة مشتريات 12", "supplier_id": 3|null, "lines": [{"item_id": 5, "expiry": "2028-07"|null, "packs": 4}]}
-- السعر = سعر الكارت دلوقتي، ورمز المورد = مورد الفاتورة (أو المورد الأساسي للصنف)
create function ph.labels_bag_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  l       jsonb;
  i       ph.items;
  v_month text;
  v_packs integer;
  v_vend  text := (select coalesce(nullif(btrim(s.short), ''), s.name) from ph.suppliers s where s.id = nullif(p ->> 'supplier_id', '')::bigint);
  v_n     integer := 0;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  for l in select * from jsonb_array_elements(coalesce(p -> 'lines', '[]'::jsonb)) loop
    v_packs := coalesce(floor(nullif(l ->> 'packs', '')::numeric), 0)::integer;
    continue when v_packs < 1;
    select * into i from ph.items where id = nullif(l ->> 'item_id', '')::bigint;
    continue when not found;
    v_month := left(nullif(l ->> 'expiry', ''), 7);   -- '2028-07' أو تاريخ كامل '2028-07-28'
    if v_month is not null and v_month !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then v_month := null; end if;
    insert into ph.labels_bag (item_id, expiry, packs, price, vendor, src, created_by)
    values (i.id, (v_month || '-01')::date, least(v_packs, 9999), i.public_price,
            coalesce(v_vend, (select coalesce(nullif(btrim(s.short), ''), s.name) from ph.suppliers s where s.id = i.supplier_id)),
            nullif(left(btrim(coalesce(p ->> 'src', '')), 120), ''), auth.uid());
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('added', v_n, 'in_bag', (select count(*) from ph.labels_bag));
end $$;

-- «عدد الملصقات» للسطر: صفر = يتشال من الحقيبة
create function ph.labels_bag_set(p_id bigint, p_packs integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if p_packs is null or p_packs < 0 or p_packs > 9999 then raise exception 'عدد الملصقات من 0 لـ 9999'; end if;
  if p_packs = 0 then delete from ph.labels_bag where id = p_id;
  else update ph.labels_bag set packs = p_packs where id = p_id;
  end if;
  return jsonb_build_object('in_bag', (select count(*) from ph.labels_bag));
end $$;

-- «تفريغ حقيبة الملصقات» (فاضي = كلها، أو السطور اللي اتطبعت بس)
create function ph.labels_bag_clear(p_ids bigint[] default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  delete from ph.labels_bag where p_ids is null or id = any (p_ids);
  get diagnostics v_n = row_count;
  return jsonb_build_object('removed', v_n, 'in_bag', (select count(*) from ph.labels_bag));
end $$;

revoke all on function ph.labels_data(), ph.labels_bag_add(jsonb), ph.labels_bag_set(bigint, integer), ph.labels_bag_clear(bigint[]) from public, anon;
grant execute on function ph.labels_data(), ph.labels_bag_add(jsonb), ph.labels_bag_set(bigint, integer), ph.labels_bag_clear(bigint[]) to authenticated;
