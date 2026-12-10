-- 202612106700_agza_purchase_return_edit — أجزا (2026-12-10): «تعديل» و«حذف» اشعار مرتجع مشتريات محفوظ زي فارما فلاي (البند 264).
--   فارما فلاي: المرتجع في نفس جدول الفواتير ونفس الشاشة، فيه «تعديل» و«حذف» زي الفاتورة، والسجل «تعديل مرتجع مشتريات».
--   الدفاتر في أجزا مابتتعدلش ولا بتتمسح، فالاتنين حركات بالفرق:
--     1) ph.edit_purchase_return(p): الاشعار بحالته الجديدة (رأسه وسطوره، سطر لكل صلاحية زي الحفظ). اللي رجع زيادة بيطلع من المخزون
--        (لو موجود في مخزن الاشعار)، واللي اتشال بيرجع المخزون، بيوم حركة الاشعار الأصلية؛ والفرق في حساب المورد بيوم الاشعار في الحساب.
--     2) ph.delete_purchase_return(p): كل اللي رجع بيرجع المخزون، والاشعار بيطلع من حساب المورد، والرأس بيفضل «deleted» من غير سطور.
--     3) ph.purchase_return_edits: سجل كل تعديل وحذف (اللي اتغيّر، والاشعار قبله)، مابيتعدلش ولا بيتمسح.
--     مابيتعدلش ولا بيتمسح: اشعار معمول من فاتورة مشتريات («−» على السطر: بيتبع الفاتورة)، والمنقول من فارما فلاي (بيتعدل هناك)،
--     ومخزنه. المورد مايتغيرش ولا الاشعار يتمسح لو اتقفل في «سداد». الصلاحية زي فارما فلاي: المالك والمدير (المرتجع ليهم)، ومن غير
--     «يمكنه تعديل فواتير الشراء» لأ.
-- الرجوع: drop function ph.edit_purchase_return(jsonb), ph.delete_purchase_return(jsonb), ph.purchase_return_edit_load(bigint),
--   ph.purchase_return_edit_block(bigint); drop table ph.purchase_return_edits; ph.forbid_posted_header / ph.forbid_posted_lines من
--   202612106600، وph.purchase_view من 202612106500؛ الحالة: check (status in ('draft', 'posted')) بعد ما مايبقاش فيه اشعار ممسوح؛
--   delete from ph.menu_rpcs where path in ('rpc/edit_purchase_return', 'rpc/delete_purchase_return', 'rpc/purchase_return_edit_load').

-- -----------------------------------------------------------------------------------------------------
-- حالة «اتمسح»
do $$
declare c text;
begin
  select conname into c from pg_constraint
  where conrelid = 'ph.purchase_returns'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%status%draft%posted%';
  if c is not null then execute format('alter table ph.purchase_returns drop constraint %I', c); end if;
end $$;
alter table ph.purchase_returns add constraint purchase_returns_status_check check (status in ('draft', 'posted', 'deleted'));

-- سجل التعديلات
create table ph.purchase_return_edits (
  id          bigint generated always as identity primary key,
  return_id   bigint not null references ph.purchase_returns (id),
  at          timestamptz not null default now(),
  by_user     uuid default auth.uid(),
  client_uuid uuid unique,
  old_total   numeric(14, 2) not null,
  new_total   numeric(14, 2) not null,
  changes     jsonb not null,                     -- [{kind: add | edit | delete | doc | date | supplier | total | delete_return, …}]
  before      jsonb not null                      -- الاشعار قبل التعديل (رأسه وسطوره)
);
create index purchase_return_edits_doc on ph.purchase_return_edits (return_id, id);
comment on table ph.purchase_return_edits is 'سجل «تعديل مرتجع مشتريات» و«حذف» زي فارما فلاي: اللي اتغيّر والاشعار قبله. مابيتعدلش ولا بيتمسح';
create trigger purchase_return_edits_locked before update or delete on ph.purchase_return_edits for each row execute function ph.forbid_change();
alter table ph.purchase_return_edits enable row level security;
create policy staff_read on ph.purchase_return_edits for select to authenticated
  using ((select ph.has_role(array['owner', 'manager'])));
revoke all on ph.purchase_return_edits from public, anon, authenticated;
grant select on ph.purchase_return_edits to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- القفل: زي 202612106600، وزيادة اشعار المرتجع اللي بيتعدل أو بيتمسح (ph.editing_return) للاشعار ده بس
create or replace function ph.forbid_posted_header() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status in ('posted', 'deleted') then
    if tg_op = 'UPDATE' and old.status = 'posted' and new.status in ('posted', 'deleted')
       and ((tg_table_name = 'purchase_invoices' and current_setting('ph.editing_purchase', true) = old.id::text)
         or (tg_table_name = 'purchase_returns' and current_setting('ph.editing_return', true) = old.id::text)) then
      return new;
    end if;
    if old.status = 'deleted' then
      raise exception 'المستند % اتمسح: مابيتعدلش', coalesce(old.no, old.id::text) using errcode = '55000';
    end if;
    raise exception 'المستند % اترحّل: مابيتعدلش. اعمل مستند عكسي', coalesce(old.no, old.id::text) using errcode = '55000';
  end if;
  return coalesce(new, old);
end $$;

create or replace function ph.forbid_posted_lines() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_id     bigint := (to_jsonb(coalesce(new, old)) ->> tg_argv[1])::bigint;
  v_status text;
begin
  if ph.importing() then return coalesce(new, old); end if;   -- النقل بيكتب المستند مرحّل من الأول
  if (tg_argv[0] = 'purchase_invoices' and current_setting('ph.editing_purchase', true) = v_id::text)
     or (tg_argv[0] = 'purchase_returns' and current_setting('ph.editing_return', true) = v_id::text) then
    return coalesce(new, old);                                 -- «تعديل» / «حذف» للمستند ده بس
  end if;
  execute format('select status from ph.%I where id = $1', tg_argv[0]) into v_status using v_id;
  if v_status in ('posted', 'deleted') then
    raise exception 'سطور مستند مرحّل مابتتعدلش (%)', tg_table_name using errcode = '55000';
  end if;
  return coalesce(new, old);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- ليه الاشعار ده مايتعدلش (ولا يتمسح) للمستخدم ده؟ (فاضي = يتعدل)
create function ph.purchase_return_edit_block(p_id bigint) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  r ph.purchase_returns;
begin
  select * into r from ph.purchase_returns where id = p_id;
  if found and r.status = 'deleted' then return 'اشعار المرتجع ده اتمسح'; end if;
  if not found or r.status <> 'posted' then return 'اشعار المرتجع ده مش موجود'; end if;
  if not ph.has_role(array['owner', 'manager'])
     or (not ph.has_role(array['owner']) and (select s.perms ->> 'edit_purchases' from ph.staff s where s.user_id = auth.uid()) = 'false') then
    return 'غير مسموح لك بتعديل فواتير المشتريات';
  end if;
  if r.source <> 'ph' then
    return 'الاشعار ده منقول من فارما فلاي: بيتعدل في فارما فلاي، والنسخة الليلية بتجيب التعديل';
  end if;
  if r.purchase_id is not null then
    return 'الاشعار ده معمول من فاتورة المشتريات رقم ' ||
      coalesce((select coalesce(i.supplier_doc_no, i.no) from ph.purchase_invoices i where i.id = r.purchase_id), '') ||
      ' («−» على السطر): بيتبع الفاتورة، مابيتعدلش ولا بيتمسح لوحده';
  end if;
  return null;
end $$;
revoke all on function ph.purchase_return_edit_block(bigint) from public, anon, authenticated;

-- الاشعار بسطوره لشاشة المرتجع (وضع التعديل). الكمية علب (الوحدات ÷ الأجزاء)، والخصم من القيمة، و«have» = أقصى اللي يرجع
create function ph.purchase_return_edit_load(p_id bigint) returns jsonb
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
               'card_price', y.cp, 'onhand', coalesce((select sum(sb.qty_units) from ph.stock_balances sb where sb.item_id = y.item_id), 0))
             order by y.name_en, y.expiry)
      from (select it.id as item_id, it.name_en, it.name_ar, greatest(it.pack_parts, 1) as parts, it.unit_name, b.id as batch_id, b.expiry,
                   l.qty_units as units, round(l.qty_units / greatest(it.pack_parts, 1), 2) as pk, it.public_price as cp,
                   coalesce(l.value, round(l.qty_units * coalesce(b.unit_cost, 0), 2)) as v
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
comment on function ph.purchase_return_edit_load(bigint) is '«تعديل مرتجع مشتريات»: رأس الاشعار وسطوره لشاشة المرتجع';

-- -----------------------------------------------------------------------------------------------------
-- التعديل. {"client_uuid", "return_id", "supplier_id", "credit_note_no", "return_date", "net_total", "location_id"?,
--   "lines": [{"item_id", "batch_id", "packs", "bonus", "disc", "disc2", "price"}]} (زي ph.save_purchase_return)
create function ph.edit_purchase_return(p jsonb) returns jsonb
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
    select * into bt from ph.batches where id = (l ->> 'batch_id')::bigint and item_id = it.id;
    if not found then raise exception 'اختار صلاحية % من الموجود', it.name_en; end if;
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
           b.expiry as x, b.unit_cost as cost
    from (select e2.key::bigint as batch_id, (e2.value ->> 'q')::numeric as q, (e2.value ->> 'v')::numeric as v,
                 (e2.value ->> 'item')::bigint as item, e2.value ->> 'name' as name, (e2.value ->> 'parts')::numeric as parts
          from jsonb_each(v_acc) e2) n
    full join (select rl.batch_id, rl.qty_units as q, coalesce(rl.value, 0) as v from ph.purchase_return_lines rl where rl.return_id = v_id) o
      on o.batch_id = n.batch_id
    join ph.batches b on b.id = coalesce(n.batch_id, o.batch_id)
    join ph.items i on i.id = b.item_id
  loop
    if r.q1 > r.q0 then
      select coalesce(sum(sb.qty_units), 0) into v_have from ph.stock_balances sb where sb.batch_id = r.batch_id and sb.location_id = x.location_id;
      if r.q1 - r.q0 > v_have then
        raise exception 'المرتجع من % (صلاحية %) أكتر من الموجود في %: الموجود % علبة', r.name,
          coalesce(to_char(r.x, 'MM/YYYY'), 'من غير'), v_loc.name, trim_scale(round((v_have + r.q0) / greatest(r.parts, 1), 2));
      end if;
    end if;
    if r.q1 <> r.q0 then
      insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (v_day, r.item_id, r.batch_id, x.location_id, r.q0 - r.q1, r.cost, 'purchase_return', v_id);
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
comment on function ph.edit_purchase_return(jsonb) is '«تعديل مرتجع مشتريات» زي فارما فلاي: الاشعار بحالته الجديدة، والفرق حركات في المخزون وحساب المورد';

-- الحذف. {"client_uuid", "return_id"}
create function ph.delete_purchase_return(p jsonb) returns jsonb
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
    if rl.qty_units <> 0 then
      insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
      values (v_day, bt.item_id, bt.id, x.location_id, rl.qty_units, bt.unit_cost, 'purchase_return', v_id);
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
comment on function ph.delete_purchase_return(jsonb) is '«حذف» اشعار مرتجع مشتريات زي فارما فلاي: اللي رجع بيرجع المخزون، والاشعار بيطلع من حساب المورد';

-- -----------------------------------------------------------------------------------------------------
-- «بحث» (F3): زي 202612106500، والاشعار فيه «آخر تعديل» وهل يتعدل
create or replace function ph.purchase_view(p_kind text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if p_kind = 'purchase' then
    perform ph.require_role(array['owner', 'manager', 'pharmacist']);
    select jsonb_build_object(
      'kind', 'purchase', 'id', i.id, 'code', coalesce(i.supplier_doc_no, i.legacy_no, i.no), 'our_no', i.no, 'day', i.invoice_date,
      'supplier', s.name, 'supplier_no', s.legacy_id, 'location', lo.name, 'note', i.note, 'by', st.name,
      'at', to_char(i.created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI'),
      'total', coalesce(i.total, 0), 'adjust', i.header_adjust, 'paid', i.paid_amount,
      'settled', exists (select 1 from ph.settled_purchases x where x.doc_type = 'purchase' and x.doc_id = i.id),
      'return_no', (select coalesce(r.credit_note_no, r.no) from ph.purchase_returns r where r.purchase_id = i.id and r.status = 'posted' order by r.id limit 1),
      'source', i.source,
      'edit_block', ph.purchase_edit_block(i.id),
      'edits', (select count(*) from ph.purchase_edits e where e.purchase_id = i.id),
      'edited_at', (select to_char(max(e.at) at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI') from ph.purchase_edits e where e.purchase_id = i.id),
      'edited_by', (select st2.name from ph.purchase_edits e left join ph.staff st2 on st2.user_id = e.by_user
                    where e.purchase_id = i.id order by e.id desc limit 1),
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'code', it.id, 'name', it.name_en, 'packs', l.packs, 'bonus', l.bonus_packs, 'price', l.public_price,
                 'disc', case when l.packs * l.public_price > 0 then round(100 * (1 - l.cost_total / (l.packs * l.public_price)), 4) end,
                 'cost', round(l.cost_total / l.packs, 3), 'total', l.cost_total, 'expiry', l.expiry,
                 'returned', exists (select 1 from ph.purchase_returns r join ph.purchase_return_lines rl on rl.return_id = r.id
                                     where r.purchase_id = i.id and rl.batch_id = l.batch_id)) order by l.id)
        from ph.purchase_invoice_lines l join ph.items it on it.id = l.item_id
        where l.invoice_id = i.id), '[]'::jsonb))
      into v
    from ph.purchase_invoices i
    join ph.suppliers s on s.id = i.supplier_id
    left join ph.locations lo on lo.id = i.location_id
    left join ph.staff st on st.user_id = i.by_user
    where i.id = p_id and i.status = 'posted';
  elsif p_kind = 'purchase_return' then
    perform ph.require_role(array['owner', 'manager']);
    select jsonb_build_object(
      'kind', 'purchase_return', 'id', x.id, 'code', coalesce(x.credit_note_no, x.legacy_no, x.no), 'our_no', x.no,
      'day', coalesce(x.return_date, (x.posted_at at time zone 'Africa/Cairo')::date),
      'supplier', s.name, 'supplier_no', s.legacy_id, 'location', lo.name, 'by', st.name,
      'at', to_char(x.created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI'),
      'total', coalesce(x.total, 0), 'adjust', x.header_adjust,
      'settled', exists (select 1 from ph.settled_purchases y where y.doc_type = 'purchase_return' and y.doc_id = x.id),
      'purchase_no', (select coalesce(pi.supplier_doc_no, pi.no) from ph.purchase_invoices pi where pi.id = x.purchase_id),
      'source', x.source,
      'edit_block', ph.purchase_return_edit_block(x.id),
      'edits', (select count(*) from ph.purchase_return_edits e where e.return_id = x.id),
      'edited_at', (select to_char(max(e.at) at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI') from ph.purchase_return_edits e where e.return_id = x.id),
      'edited_by', (select st2.name from ph.purchase_return_edits e left join ph.staff st2 on st2.user_id = e.by_user
                    where e.return_id = x.id order by e.id desc limit 1),
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'code', it.id, 'name', it.name_en, 'expiry', b.expiry, 'units', l.qty_units, 'parts', it.pack_parts, 'unit_name', it.unit_name,
                 'packs', round(l.qty_units / it.pack_parts, 2), 'price', b.public_price,
                 'disc', case when l.qty_units * b.public_price > 0
                              then round(100 * (1 - coalesce(l.value, round(l.qty_units * coalesce(b.unit_cost, 0), 2)) / (l.qty_units / it.pack_parts * b.public_price)), 4) end,
                 'total', coalesce(l.value, round(l.qty_units * coalesce(b.unit_cost, 0), 2))) order by it.name_en, b.expiry)
        from ph.purchase_return_lines l join ph.batches b on b.id = l.batch_id join ph.items it on it.id = b.item_id
        where l.return_id = x.id), '[]'::jsonb))
      into v
    from ph.purchase_returns x
    join ph.suppliers s on s.id = x.supplier_id
    left join ph.locations lo on lo.id = x.location_id
    left join ph.staff st on st.user_id = x.by_user
    where x.id = p_id and x.status = 'posted';
  else
    raise exception 'نوع مش معروف: %', p_kind;
  end if;
  return v;
end $$;

revoke all on function ph.purchase_return_edit_load(bigint), ph.edit_purchase_return(jsonb), ph.delete_purchase_return(jsonb) from public, anon;
grant execute on function ph.purchase_return_edit_load(bigint), ph.edit_purchase_return(jsonb), ph.delete_purchase_return(jsonb) to authenticated;
insert into ph.menu_rpcs (path, keys) values
  ('rpc/edit_purchase_return', '{preturns}'), ('rpc/delete_purchase_return', '{preturns}'), ('rpc/purchase_return_edit_load', '{preturns}');
