-- 202612081200_agza_tools — أجزا (2026-12-08): قايمة «أدوات»: «مفكرة الأحوال» و«قائمة المهام» و«دليل التليفونات»
--   و«ملاحظات تقرير النواقص»، زي فارما فلاي. بيانات بس: مفيش مخزون ولا فلوس.
--   النقل: Remarks (اللي لسه مفتوحة) و ReorderRemarks و TaskList و yPersons / yTels / yTelTypes.
-- الرجوع: drop function ph.import_tools(), ph.note_list(text), ph.note_save(text, bigint, text), ph.note_delete(bigint), ph.task_list(),
--   ph.task_add(text), ph.task_done(bigint, boolean), ph.task_done_all(bigint), ph.phone_list(), ph.phone_save(integer, text, jsonb),
--   ph.phone_delete(integer);
--   drop table ph.notes, ph.tasks, ph.phone_numbers, ph.phone_people, ph.phone_kinds,
--     stage.notes, stage.tasks, stage.phone_numbers, stage.phone_people, stage.phone_kinds;

create table stage.notes (kind text, code bigint, body text, at timestamp);
create table stage.tasks (code bigint, body text, done boolean, operation integer, item_code bigint, started_at timestamp, ended_at timestamp);
create table stage.phone_kinds (code bigint, name text);
create table stage.phone_people (code bigint, name text);
create table stage.phone_numbers (person_code bigint, kind_code bigint, tel text);

create table ph.notes (
  id      bigint generated always as identity primary key,
  kind    text not null check (kind in ('shift', 'reorder')),       -- مفكرة الأحوال · ملاحظات تقرير النواقص
  pf_code bigint,                                                   -- رقمها في فارما فلاي (فاضي = اتكتبت في أجزا)
  body    text not null check (char_length(btrim(body)) between 1 and 500),
  at      timestamptz not null default now(),
  by_user uuid,
  unique (kind, pf_code)
);
create table ph.tasks (
  id      bigint generated always as identity primary key,
  pf_code bigint unique,
  body    text not null check (char_length(btrim(body)) between 1 and 500),
  item_id bigint references ph.items (id) on delete set null,
  at      timestamptz not null default now(),
  done    boolean not null default false,
  done_at timestamptz,
  done_by uuid
);
create index tasks_open on ph.tasks (at desc, id desc) where not done;
create table ph.phone_kinds (
  id      smallint generated always as identity primary key,
  pf_code bigint unique,
  name    text not null unique check (char_length(btrim(name)) between 1 and 30)
);
create table ph.phone_people (
  id   integer generated always as identity primary key,
  no   integer not null unique,                                     -- الرقم اللي بيظهر (ID في فارما فلاي)
  name text not null check (char_length(btrim(name)) between 2 and 120)
);
create table ph.phone_numbers (
  id        integer generated always as identity primary key,
  person_id integer not null references ph.phone_people (id) on delete cascade,
  kind_id   smallint references ph.phone_kinds (id),
  tel       text not null check (char_length(btrim(tel)) between 2 and 40),
  line      integer not null default 1
);
create index phone_numbers_person on ph.phone_numbers (person_id);

alter table ph.notes enable row level security;
alter table ph.tasks enable row level security;
alter table ph.phone_kinds enable row level security;
alter table ph.phone_people enable row level security;
alter table ph.phone_numbers enable row level security;
create policy staff_read on ph.notes for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
create policy staff_read on ph.tasks for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
create policy staff_read on ph.phone_kinds for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
create policy staff_read on ph.phone_people for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
create policy staff_read on ph.phone_numbers for select to authenticated
  using ((select ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])));
revoke all on ph.notes, ph.tasks, ph.phone_kinds, ph.phone_people, ph.phone_numbers from public, anon, authenticated;
grant select on ph.notes, ph.tasks, ph.phone_kinds, ph.phone_people, ph.phone_numbers to authenticated;

-- النقل (بعد ph.import_history): لو اتنده تاني مايكررش
create function ph.import_tools() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;

  insert into ph.notes (kind, pf_code, body, at)
  select s.kind, s.code, left(btrim(s.body), 500), coalesce(s.at, now())
  from stage.notes s
  where s.kind in ('shift', 'reorder') and btrim(coalesce(s.body, '')) <> ''
  order by s.kind, s.code
  on conflict (kind, pf_code) do nothing;

  insert into ph.tasks (pf_code, body, item_id, at, done, done_at)
  select s.code, left(btrim(s.body), 500), i.id, coalesce(s.started_at, now()), coalesce(s.done, false),
         case when s.done then s.ended_at end
  from stage.tasks s left join ph.items i on i.id = s.item_code
  where btrim(coalesce(s.body, '')) <> ''
  order by s.code
  on conflict (pf_code) do nothing;

  insert into ph.phone_kinds (pf_code, name)
  select distinct on (left(btrim(s.name), 30)) s.code, left(btrim(s.name), 30)
  from stage.phone_kinds s where btrim(coalesce(s.name, '')) <> ''
  order by left(btrim(s.name), 30), s.code
  on conflict do nothing;

  insert into ph.phone_people (no, name)
  select distinct on (s.code) s.code, left(btrim(s.name), 120)
  from stage.phone_people s where s.code > 0 and char_length(btrim(coalesce(s.name, ''))) >= 2
  order by s.code
  on conflict (no) do nothing;

  insert into ph.phone_numbers (person_id, kind_id, tel, line)
  select p.id, k.id, left(btrim(s.tel), 40), row_number() over (partition by p.id order by s.tel)
  from stage.phone_numbers s
  join ph.phone_people p on p.no = s.person_code
  left join ph.phone_kinds k on k.pf_code = s.kind_code
  where char_length(btrim(coalesce(s.tel, ''))) >= 2
    and not exists (select 1 from ph.phone_numbers x where x.person_id = p.id);

  select jsonb_build_object('notes', (select count(*) from ph.notes where kind = 'shift'),
                            'reorder_notes', (select count(*) from ph.notes where kind = 'reorder'),
                            'tasks_open', (select count(*) from ph.tasks where not done),
                            'phones', (select count(*) from ph.phone_people)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('tools', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_tools() from public, anon, authenticated;

-- ------------------------------------------------------------------ «مفكرة الأحوال» ('shift') و«ملاحظات تقرير النواقص» ('reorder')
create function ph.note_list(p_kind text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if coalesce(p_kind, '') not in ('shift', 'reorder') then raise exception 'نوع المذكرة مش معروف'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'at', n.at) order by n.at desc, n.id desc), '[]'::jsonb)
          from ph.notes n where n.kind = p_kind);
end $$;

-- p_id فاضي = «اضافة» (أي موظف)، وإلا «تعديل» (المالك والمدير والصيدلي)
create function ph.note_save(p_kind text, p_id bigint, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_body text := left(btrim(coalesce(p_body, '')), 500);
  v_id   bigint := p_id;
begin
  perform ph.require_role(case when p_id is null then array['owner', 'manager', 'pharmacist', 'cashier']
                               else array['owner', 'manager', 'pharmacist'] end);
  if coalesce(p_kind, '') not in ('shift', 'reorder') then raise exception 'نوع المذكرة مش معروف'; end if;
  if v_body = '' then raise exception 'اكتب المذكرة'; end if;
  if p_id is null then
    insert into ph.notes (kind, body, by_user) values (p_kind, v_body, auth.uid()) returning id into v_id;
  else
    update ph.notes set body = v_body where id = p_id and kind = p_kind;
    if not found then raise exception 'المذكرة مش موجودة'; end if;
  end if;
  return jsonb_build_object('id', v_id, 'list', ph.note_list(p_kind));
end $$;

create function ph.note_delete(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_kind text;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  delete from ph.notes where id = p_id returning kind into v_kind;
  if v_kind is null then raise exception 'المذكرة مش موجودة'; end if;
  return ph.note_list(v_kind);
end $$;

-- ------------------------------------------------------------------ «قائمة المهام»: المفتوحة بس، الأحدث فوق
create function ph.task_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'body', t.body, 'item', t.item_id) order by t.at desc, t.id desc), '[]'::jsonb)
          from ph.tasks t where not t.done);
end $$;

create function ph.task_add(p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_body text := left(btrim(coalesce(p_body, '')), 500);
  v_id   bigint;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_body = '' then raise exception 'اكتب المهمة'; end if;
  insert into ph.tasks (body) values (v_body) returning id into v_id;
  return jsonb_build_object('id', v_id, 'body', v_body, 'item', null);
end $$;

create function ph.task_done(p_id bigint, p_done boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  update ph.tasks set done = coalesce(p_done, true), done_at = case when coalesce(p_done, true) then now() end,
                      done_by = case when coalesce(p_done, true) then auth.uid() end
  where id = p_id;
  if not found then raise exception 'المهمة مش موجودة'; end if;
  return coalesce(p_done, true);
end $$;

-- «انهاء الكل»: اللي كانت قدامه بس (p_upto = أكبر رقم في القايمة المفتوحة)، مش اللي اتضافت بعد ما فتحها
create function ph.task_done_all(p_upto bigint) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  perform ph.require_role(array['owner', 'manager']);
  update ph.tasks set done = true, done_at = now(), done_by = auth.uid() where not done and id <= coalesce(p_upto, 0);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ------------------------------------------------------------------ «دليل التليفونات»
create function ph.phone_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return jsonb_build_object(
    'kinds', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name) order by k.id), '[]'::jsonb) from ph.phone_kinds k),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'no', p.no, 'name', p.name,
                  'numbers', coalesce((select jsonb_agg(jsonb_build_object('kind', n.kind_id, 'tel', n.tel) order by n.line, n.id)
                                       from ph.phone_numbers n where n.person_id = p.id), '[]'::jsonb)) order by p.no), '[]'::jsonb)
               from ph.phone_people p));
end $$;

-- p_numbers = [{"kind": رقم النوع أو null, "tel": "…"}]، والسطر الفاضي مايتسجلش
create function ph.phone_save(p_id integer, p_name text, p_numbers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := left(btrim(coalesce(p_name, '')), 120);
  v_id   integer := p_id;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if char_length(v_name) < 2 then raise exception 'اكتب الاسم'; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_numbers, '[]'::jsonb)) e
             where btrim(coalesce(e ->> 'tel', '')) <> '' and (char_length(btrim(e ->> 'tel')) < 2 or char_length(btrim(e ->> 'tel')) > 40)) then
    raise exception 'رقم التليفون مش مظبوط';
  end if;
  if p_id is null then
    insert into ph.phone_people (no, name) values ((select coalesce(max(no), 0) + 1 from ph.phone_people), v_name) returning id into v_id;
  else
    update ph.phone_people set name = v_name where id = p_id;
    if not found then raise exception 'الاسم مش موجود في الدليل'; end if;
    delete from ph.phone_numbers where person_id = v_id;
  end if;
  insert into ph.phone_numbers (person_id, kind_id, tel, line)
  select v_id, k.id, btrim(e.v ->> 'tel'), e.n
  from jsonb_array_elements(coalesce(p_numbers, '[]'::jsonb)) with ordinality e (v, n)
  left join ph.phone_kinds k on k.id::text = e.v ->> 'kind'
  where btrim(coalesce(e.v ->> 'tel', '')) <> '';
  return jsonb_build_object('id', v_id, 'list', ph.phone_list());
end $$;

create function ph.phone_delete(p_id integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  delete from ph.phone_people where id = p_id;
  if not found then raise exception 'الاسم مش موجود في الدليل'; end if;
  return ph.phone_list();
end $$;
