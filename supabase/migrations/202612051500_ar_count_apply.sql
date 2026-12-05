-- 202612051500_ar_count_apply (owner 2026-12-05: «لما اجرد يبقى في فروقات تبقى ادوس لك خلاص ظبط الفروقات، يبقى انت تخش على السيستم تعمل من … كنترول بي
-- اللي هو تعديل الاصناف. مش هنعمل جرد، الجرد ده للجرد بس».)
-- «ظبط الفروقات» in the count's «النتيجة»: HE presses, HIS robot on the laptop types every difference in PharmaFly's own «تعديل المخزون» (Ctrl+B):
-- more found = «اضافة أصناف لتعديل المخزون», less = «خصم أصناف لتعديل المخزون», at the expiry that was counted. Never PharmaFly's own count (جرد).
--   ar_count_apply : one row per count entry he sent, with the differences as they were when he pressed (what is typed), status:
--       requested  he pressed: waits for the laptop
--       running    the laptop took it
--       stopped    it could not go on (why = the reason); only HIS «جرّب تاني» sends it again
--       done       saved in PharmaFly; the count entry turns «applied» in the same step
--       cancelled  he took it back before the laptop typed it, or the count entry was closed meanwhile
-- Who writes: only HIS signed-in account sends (ar_count_apply_request) or takes back (ar_count_apply_cancel). The laptop's key can only take one and report
-- on it (ar_count_apply_claim / ar_count_apply_report): it never makes one and never changes what is typed. A staff counter has no way in: no policy for them.
-- Read: the OWNER only. Nothing here touches PharmaFly.
-- Rollback: drop function public.ar_count_apply_report(text, uuid, text, text); drop function public.ar_count_apply_claim(text);
--   drop function public.ar_count_apply_cancel(uuid); drop function public.ar_count_apply_request(uuid[]); drop table public.ar_count_apply;

create table if not exists public.ar_count_apply (
  entry_id uuid primary key references public.ar_count_entries (id) on delete cascade,
  item_id bigint not null,
  item_name text check (item_name is null or char_length(item_name) <= 120),
  diffs jsonb not null check (jsonb_typeof(diffs) = 'array' and jsonb_array_length(diffs) between 1 and 12),
  parts int not null default 1 check (parts >= 1),
  status text not null default 'requested' check (status in ('requested', 'running', 'stopped', 'done', 'cancelled')),
  why text check (why is null or char_length(why) <= 300),
  pressed_at timestamptz not null default now(),
  done_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists ar_count_apply_open on public.ar_count_apply (pressed_at) where status in ('requested', 'running');
alter table public.ar_count_apply enable row level security;
drop policy if exists "Owner reads ar count apply" on public.ar_count_apply;
create policy "Owner reads ar count apply" on public.ar_count_apply for select to authenticated
  using ((select auth.uid()) = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid);

-- ---------- his button ----------
-- the entries he picked that still wait (pending, a real difference): sent with their differences of NOW; one already sent and not stopped is left as it is
create or replace function public.ar_count_apply_request(p_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_n int;
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then
    raise exception 'owner only' using errcode = '42501';
  end if;
  if p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 500 then return jsonb_build_object('ok', false, 'error', 'ids'); end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_count_apply'));
  insert into public.ar_count_apply as a (entry_id, item_id, item_name, diffs, parts)
  select e.id, e.item_id, left(e.item_name, 120), e.diffs, greatest(coalesce(e.parts, 1), 1)
    from public.ar_count_entries e
   where e.id = any (p_ids) and e.status = 'pending' and e.result = 'diff'
     and jsonb_typeof(e.diffs) = 'array' and jsonb_array_length(e.diffs) between 1 and 12
  on conflict (entry_id) do update
     set item_id = excluded.item_id, item_name = excluded.item_name, diffs = excluded.diffs, parts = excluded.parts,
         status = 'requested', why = null, pressed_at = now(), done_at = null, updated_at = now()
   where a.status in ('stopped', 'cancelled');
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'n', v_n);
end $function$;
revoke all on function public.ar_count_apply_request(uuid[]) from public, anon;
grant execute on function public.ar_count_apply_request(uuid[]) to authenticated;

-- taken back: only while the laptop has not taken it, or after it stopped
create or replace function public.ar_count_apply_cancel(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then
    raise exception 'owner only' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_count_apply'));
  update public.ar_count_apply set status = 'cancelled', updated_at = now() where entry_id = p_id and status in ('requested', 'stopped');
  if not found then return jsonb_build_object('ok', false, 'error', 'not_open'); end if;
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public.ar_count_apply_cancel(uuid) from public, anon;
grant execute on function public.ar_count_apply_cancel(uuid) to authenticated;

-- ---------- the laptop: take one, report on it (with the laptop key) ----------
-- one at a time: a «running» one first (a run that ended half way is looked at again), then the oldest press. A request whose entry was closed
-- meanwhile (marked applied by hand, cancelled) is cancelled; one whose entry was changed after the press stops for his look.
create or replace function public.ar_count_apply_claim(p_key text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_hash text; v_id uuid; v_row jsonb;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'bad key' using errcode = '28000'; end if;
  v_hash := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  update public.ar_sync_keys set last_used_at = now() where key_hash = v_hash;
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_count_apply'));
  update public.ar_count_apply a set status = 'cancelled', why = 'الجرد اتقفل قبل ما يتظبط', updated_at = now()
    from public.ar_count_entries e
   where e.id = a.entry_id and a.status = 'requested' and e.status <> 'pending';
  update public.ar_count_apply a set status = 'stopped', why = 'الجرد اتعدّل بعد ما دوست «ظبط الفروقات»: دوس «جرّب تاني»', updated_at = now()
    from public.ar_count_entries e
   where e.id = a.entry_id and a.status = 'requested' and e.diffs is distinct from a.diffs;
  select a.entry_id into v_id from public.ar_count_apply a
   where a.status in ('requested', 'running')
   order by (a.status = 'running') desc, a.pressed_at, a.entry_id limit 1;
  if v_id is null then return jsonb_build_object('ok', true, 'row', null); end if;
  update public.ar_count_apply set status = 'running', updated_at = now() where entry_id = v_id;
  select to_jsonb(a) || jsonb_build_object('counted_at', e.counted_at, 'entry_status', e.status) into v_row
    from public.ar_count_apply a join public.ar_count_entries e on e.id = a.entry_id where a.entry_id = v_id;
  return jsonb_build_object('ok', true, 'row', v_row);
end $function$;
revoke all on function public.ar_count_apply_claim(text) from public;
grant execute on function public.ar_count_apply_claim(text) to anon, authenticated;

-- «done» = saved in PharmaFly: the count entry is applied at the same moment. «stopped» = the reason goes on his page
create or replace function public.ar_count_apply_report(p_key text, p_entry uuid, p_status text, p_why text default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_hash text; v_st text;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'bad key' using errcode = '28000'; end if;
  v_hash := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  update public.ar_sync_keys set last_used_at = now() where key_hash = v_hash;
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  if p_status is null or p_status not in ('stopped', 'done') then return jsonb_build_object('ok', false, 'error', 'status'); end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_count_apply'));
  select a.status into v_st from public.ar_count_apply a where a.entry_id = p_entry for update;
  if v_st is null then return jsonb_build_object('ok', false, 'error', 'no_request'); end if;
  if v_st not in ('running', 'stopped') then return jsonb_build_object('ok', false, 'error', 'closed', 'status', v_st); end if;
  if p_status = 'done' then
    update public.ar_count_apply set status = 'done', why = null, done_at = now(), updated_at = now() where entry_id = p_entry;
    update public.ar_count_entries set status = 'applied', applied_at = now(), updated_at = now() where id = p_entry and status = 'pending';
  else
    update public.ar_count_apply set status = 'stopped', why = nullif(left(btrim(coalesce(p_why, '')), 300), ''), updated_at = now() where entry_id = p_entry;
  end if;
  return jsonb_build_object('ok', true, 'status', p_status);
end $function$;
revoke all on function public.ar_count_apply_report(text, uuid, text, text) from public;
grant execute on function public.ar_count_apply_report(text, uuid, text, text) to anon, authenticated;
