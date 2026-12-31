-- 202612311400_ar_save_usage (needs the owner's approval on the phone)
-- Owner 2026-12-31: «انا عاوز اقلل التكلفه عالمشروع لحد الانطلاق قد ما اقدر»: the free server is used as little as possible. Nothing he sees changes.
--   1. ar_adam_wait: the laptop's helper asks ONE question that waits up to 20 seconds on the server, instead of a question every 0.7 to 2.5 seconds. A request is still taken at once.
--   2. ar_stock / ar_store_items / ar_store_generic / ar_names: a change of what the page shows always moves updated_at (the Arabic name and the price were copied without it), so the page can ask for the changed rows only.
--   3. ar_page_pulse: the open page's look of every minute (the red numbers, the notes, where he is, the age of the data) in one answer instead of about 17 requests.
--      It runs with the rights of the one who asks (row level security), so a staff member gets what he got before.
-- Rollback:
--   drop function public.ar_page_pulse(text); drop function public.ar_adam_wait(text, int);
--   drop trigger ar_stock_touch on public.ar_stock; drop trigger ar_store_items_touch on public.ar_store_items; drop trigger ar_store_generic_touch on public.ar_store_generic;
--   drop trigger ar_names_touch on public.ar_names; drop trigger ar_names_touch_new on public.ar_names; drop trigger ar_item_cancel_sets_same on public.ar_item_cancel_sets; drop function public.ar_keep_updated_at(); drop function public.ar_touch_updated_at();
--   (the page and the laptop go back to the old way by themselves when the functions are not there)

-- ---------- 1. the laptop waits instead of asking ----------
create or replace function public.ar_adam_wait(p_key text, p_seconds int default 20)
returns jsonb
language plpgsql
volatile
security definer
set search_path to ''
set statement_timeout to '30s'
as $function$
declare
  v_end timestamptz := clock_timestamp() + make_interval(secs => least(greatest(coalesce(p_seconds, 20), 0), 20));
begin
  if public.ar_adam_role(p_key) is distinct from 'laptop' then return jsonb_build_object('ok', false, 'error', 'key'); end if;
  -- only looks while it waits: nothing is written, so nothing is locked
  while clock_timestamp() < v_end and not exists (select 1 from public.ar_adam_requests r where r.status = 'new') loop
    perform pg_sleep(0.5);
  end loop;
  return public.ar_adam_claim(p_key);
end $function$;
revoke all on function public.ar_adam_wait(text, int) from public;
grant execute on function public.ar_adam_wait(text, int) to anon, authenticated;

-- ---------- 2. every change is dated ----------
create or replace function public.ar_touch_updated_at()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  new.updated_at := now();
  return new;
end $function$;
revoke all on function public.ar_touch_updated_at() from public, anon, authenticated;

drop trigger if exists ar_stock_touch on public.ar_stock;
create trigger ar_stock_touch before update on public.ar_stock for each row
  when ((old.name, old.arabic_name, old.price, old.packs, old.units, old.parts, old.exp_near, old.other)
        is distinct from (new.name, new.arabic_name, new.price, new.packs, new.units, new.parts, new.exp_near, new.other))
  execute function public.ar_touch_updated_at();

drop trigger if exists ar_store_items_touch on public.ar_store_items;
create trigger ar_store_items_touch before update on public.ar_store_items for each row
  when ((old.name, old.arabic_name, old.price) is distinct from (new.name, new.arabic_name, new.price))
  execute function public.ar_touch_updated_at();

drop trigger if exists ar_store_generic_touch on public.ar_store_generic;
create trigger ar_store_generic_touch before update on public.ar_store_generic for each row
  when ((old.gkey, old.confident, old.ingredients, old.form) is distinct from (new.gkey, new.confident, new.ingredients, new.form))
  execute function public.ar_touch_updated_at();

-- the names are written by the phones too, with their own clocks: the server's date always
drop trigger if exists ar_names_touch on public.ar_names;
create trigger ar_names_touch before update on public.ar_names for each row
  when ((old.english_name, old.arabic_name, old.status, old.spoken_name) is distinct from (new.english_name, new.arabic_name, new.status, new.spoken_name))
  execute function public.ar_touch_updated_at();
drop trigger if exists ar_names_touch_new on public.ar_names;
create trigger ar_names_touch_new before insert on public.ar_names for each row execute function public.ar_touch_updated_at();

-- the cancelled lists are sent with every update of the laptop, mostly the same: the date stays when nothing in the list changed
create or replace function public.ar_keep_updated_at()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  new.updated_at := old.updated_at;
  return new;
end $function$;
revoke all on function public.ar_keep_updated_at() from public, anon, authenticated;
drop trigger if exists ar_item_cancel_sets_same on public.ar_item_cancel_sets;
create trigger ar_item_cancel_sets_same before update on public.ar_item_cancel_sets for each row
  when (old.ids is not distinct from new.ids)
  execute function public.ar_keep_updated_at();

-- ---------- 3. the open page's look of every minute ----------
create or replace function public.ar_page_pulse(p_cut text default null)
returns jsonb
language plpgsql
stable
security invoker
set search_path to ''
as $function$
declare
  v_cut timestamp := coalesce(nullif(p_cut, '')::timestamp, (now() at time zone 'Africa/Cairo') - interval '60 days');
  v jsonb; v_sync jsonb; v_files jsonb := '{}'::jsonb; v_old record;
begin
  select count(*) as n, coalesce(sum(c.balance), 0) as amount into v_old
    from public.ar_customers c where c.balance > 0.5 and c.last_at < v_cut and c.kind <> 'pickup';
  -- the newest sends of the laptop, as ar/app.js reads them: the newest of both kinds, and the newest list among the last 60
  with s as (select l.at, l.data_at, l.status from public.ar_sync_log l
              where l.dry_run = false and l.status in ('ok', 'STORE_OK') order by l.at desc limit 60)
  select jsonb_build_object('n', (select count(*) from s),
           'row', (select to_jsonb(s) from s order by s.at desc limit 1),
           'list', (select to_jsonb(s) from s where s.status = 'ok' order by s.at desc limit 1)) into v_sync;
  -- which copy of each of the laptop's ready files is on the server (the page downloads one again only when it changed): the ones written in the last two days, the robot's pictures left out
  begin
    select coalesce(jsonb_object_agg(o.name, left(md5(coalesce(o.metadata ->> 'eTag', '') || o.updated_at::text), 10)), '{}'::jsonb) into v_files
      from storage.objects o where o.bucket_id = 'asker-private' and o.updated_at > now() - interval '2 days' and o.name not like 'robot/%';
  exception when others then v_files := '{}'::jsonb;
  end;
  select jsonb_build_object('ok', true,
    'docs',   (select count(*) from public.ar_documents d where d.status = 'new'),
    'store',  (select count(*) from public.ar_store_orders o where o.status = 'new'),
    'care',   (select count(*) from public.ar_chats c where c.waiting >= 1),
    'review', (select count(*) from public.ar_invoice_reviews r where r.status = 'ready'),
    'old',    jsonb_build_object('n', v_old.n, 'amount', v_old.amount),
    'jobs',   (select coalesce(jsonb_agg(r.job), '[]'::jsonb) from public.ar_robot_reports r where r.status = 'open'),
    'pay',    (select coalesce(jsonb_agg(jsonb_build_object('status', p.status, 'approved_at', p.approved_at, 'robot', p.robot)), '[]'::jsonb)
                 from public.ar_pay_orders p where p.status in ('waiting', 'approved', 'mismatch')),
    'fix',    jsonb_array_length(public.ar_cash_fix_asks()),
    'wait',   exists (select 1 from public.ar_waitlist w where w.status in ('waiting', 'arrived')),
    'notes',  (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'text', n.text, 'place', n.place, 'status', n.status, 'created_at', n.created_at, 'done_at', n.done_at)
                        order by n.created_at desc), '[]'::jsonb)
                 from public.ar_notes n where n.status = 'open' or (n.status = 'done' and n.done_at > now() - interval '2 days')),
    'presence', (select jsonb_build_object('at_pharmacy', p.at_pharmacy, 'since', p.since, 'checked_at', p.checked_at) from public.ar_presence p where p.id = 1),
    'sync',   v_sync,
    'files',  v_files,
    -- one word that changes when anything the «الوارد» list shows changes (the same rows ar/app.js reads)
    'inbox',  (select md5(coalesce(string_agg(concat_ws('|', x.id, x.status, x.sender, x.supplier, x.kind, x.file_path, x.error, x.sure, x.review, array_to_string(x.maybe, ','), x.via, md5(x.rows::text)), '~'
                        order by x.received_at desc, x.id), ''))
                 from (select i.* from public.ar_inbox i
                        where i.hidden_at is null and (i.received_at >= now() - interval '3 days' or i.maybe is not null or i.status = 'error')
                        order by i.received_at desc limit 200) x)
  ) into v;
  return v;
end $function$;
revoke all on function public.ar_page_pulse(text) from public, anon;
grant execute on function public.ar_page_pulse(text) to authenticated;
