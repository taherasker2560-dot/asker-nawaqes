-- 202612122100_agza_task_due — أجزا (2026-12-12): «قائمة المهام» بـ«تاريخ الاستحقاق» و«المخزن» (فارما فلاي TaskData:
--   «تاريخ الاستحقاق» و«كل المخازن / مخزن واحد»)، وتعديل المهمة (فارما فلاي: Update TaskList Set Description = …).
--   لمستنا: المهام اللي ليها ميعاد فوق بالأقرب، والمتأخرة بتبان في الشاشة؛ ومهمة الشيك اللي ميعاده جه بتتكتب بتاريخ استحقاقه.
--   المهمة من غير مخزن = لكل المخازن.
-- الرجوع: drop function ph.task_edit(bigint, text, date, integer); drop function ph.task_add(text, date, integer);
--   ph.task_add(text) من 202612081200؛ ph.task_list من 202612092900؛ ph.cheques_due من 202612108200؛
--   alter table ph.tasks drop column due_on, drop column location_id; delete from ph.menu_rpcs where path = 'rpc/task_edit'.

alter table ph.tasks
  add column due_on      date,
  add column location_id smallint references ph.locations (id) on delete set null;
comment on column ph.tasks.due_on is '«تاريخ الاستحقاق»: فاضي = من غير ميعاد';
comment on column ph.tasks.location_id is '«المخزن»: فاضي = كل المخازن';

-- المفتوحة الأول: اللي ليها ميعاد بالأقرب، وبعدها اللي من غير ميعاد الأحدث فوق؛ واللي خلصت النهارده تحت (زي 202612092900)
create or replace function ph.task_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'body', t.body, 'item', t.item_id, 'done', t.done,
                                                       'due', t.due_on, 'loc', t.location_id, 'loc_name', l.name)
                                    order by t.done, t.due_on nulls last, t.at desc, t.id desc), '[]'::jsonb)
          from ph.tasks t left join ph.locations l on l.id = t.location_id
          where not t.done or (t.done_at is not null and ph.business_day(t.done_at) = ph.business_day()));
end $$;

drop function ph.task_add(text);
create function ph.task_add(p_body text, p_due date default null, p_loc integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_body text := left(btrim(coalesce(p_body, '')), 500);
  v_id   bigint;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_body = '' then raise exception 'اكتب المهمة'; end if;
  if p_loc is not null and not exists (select 1 from ph.locations where id = p_loc) then raise exception 'المخزن مش موجود'; end if;
  insert into ph.tasks (body, due_on, location_id) values (v_body, p_due, p_loc) returning id into v_id;
  return (select jsonb_build_object('id', t.id, 'body', t.body, 'item', t.item_id, 'done', t.done, 'due', t.due_on, 'loc', t.location_id, 'loc_name', l.name)
          from ph.tasks t left join ph.locations l on l.id = t.location_id where t.id = v_id);
end $$;

-- «تعديل»: الكلام والميعاد والمخزن (المالك والمدير والصيدلي، زي تعديل «مفكرة الأحوال»)
create function ph.task_edit(p_id bigint, p_body text, p_due date default null, p_loc integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_body text := left(btrim(coalesce(p_body, '')), 500);
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_body = '' then raise exception 'اكتب المهمة'; end if;
  if p_loc is not null and not exists (select 1 from ph.locations where id = p_loc) then raise exception 'المخزن مش موجود'; end if;
  update ph.tasks set body = v_body, due_on = p_due, location_id = p_loc where id = p_id;
  if not found then raise exception 'المهمة مش موجودة'; end if;
  return (select jsonb_build_object('id', t.id, 'body', t.body, 'item', t.item_id, 'done', t.done, 'due', t.due_on, 'loc', t.location_id, 'loc_name', l.name)
          from ph.tasks t left join ph.locations l on l.id = t.location_id where t.id = p_id);
end $$;

-- الشيك اللي ميعاده جه: نفس 202612108200، والمهمة بتاريخ استحقاقه
create or replace function ph.cheques_due() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r       record;
  v_today date := ph.business_day();
  v_rows  jsonb := '[]'::jsonb;
  v_text  text;
begin
  if not ph.has_role(array['owner', 'manager']) then return jsonb_build_object('due', '[]'::jsonb, 'soon', '[]'::jsonb); end if;
  for r in select c.id, c.direction, c.party_id, c.amount, c.due_date, c.cheque_no from ph.cheques c
            where c.status = 'pending' and c.due_date <= v_today order by c.due_date, c.id
  loop
    continue when not ph.cheque_collect_one(r.id);
    v_text := case when r.direction = 'out' then 'يوجد شيك لصالح: ' else 'يوجد شيك من: ' end || coalesce(ph.cheque_party(r.direction, r.party_id), '') ||
              ' قيمة الشيك: ' || to_char(r.amount, 'FM999,999,990.00') || ' بتاريخ: ' || to_char(r.due_date, 'DD/MM/YYYY');
    insert into ph.tasks (body, due_on) values (left(v_text, 500), r.due_date);
    v_rows := v_rows || jsonb_build_object('id', r.id, 'cheque_no', r.cheque_no, 'direction', r.direction, 'party', ph.cheque_party(r.direction, r.party_id),
                                           'amount', r.amount, 'due', r.due_date, 'text', v_text);
  end loop;
  return jsonb_build_object('due', v_rows,
    'soon', coalesce((select jsonb_agg(ph.cheque_json(c) order by c.due_date, c.id) from ph.cheques c
                      where c.status = 'pending' and c.due_date between v_today + 1 and v_today + 3), '[]'::jsonb));
end $$;

insert into ph.menu_rpcs (path, keys) values ('rpc/task_edit', '{tasks}');
