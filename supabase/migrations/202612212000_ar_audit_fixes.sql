-- 202612212000_ar_audit_fixes (owner 2026-12-21, his code review «تفحص الاكواد … و تنضفها و بالمره تفحص اخطاءها و تصلحها»; applied only with his approval)
--   1) a count that the laptop is typing into PharmaFly (or has typed) cannot get new differences: the robot types the old ones, and the entry would say «done» with numbers nobody typed.
--      The page (ar/count.js) says «عدّه تاني» and the item is counted again as a new entry.
--   2) publishing a waiting invoice again kept only the answers to its notes: the prices he typed (L<n>), the lines he rejected (R<n>) and the names of new items (N<n>) were lost without a sign.
--   3) the site's orders have a cap for everyone together (the hourly cap is per typed number, which nobody checks).
-- No table or row is changed. Idempotent. Rollback: drop trigger ar_count_entry_guard on public.ar_count_entries; drop function public.ar_count_entry_guard();
--   then re-run ar_invoice_review_publish from 202611212000_ar_invoice_reviews.sql and ar_store_place_order from 202611190200_ar_store_item_max.sql.

create or replace function public.ar_count_entry_guard()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.diffs is distinct from old.diffs and (old.status = 'applied'
     or exists (select 1 from public.ar_count_apply a where a.entry_id = old.id and a.status = 'running')) then
    raise exception 'count_typed' using errcode = 'P0001';
  end if;
  return new;
end $function$;
revoke all on function public.ar_count_entry_guard() from public, anon, authenticated;
drop trigger if exists ar_count_entry_guard on public.ar_count_entries;
create trigger ar_count_entry_guard before update of diffs on public.ar_count_entries for each row execute function public.ar_count_entry_guard();

create or replace function public.ar_invoice_review_publish(p_key text, p_row jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r public.ar_invoice_reviews;
  v_notes jsonb := coalesce(p_row -> 'notes', '[]'::jsonb);
  v_answers jsonb;
begin
  perform public.ar_invoice_review_auth(p_key);
  if p_row is null or jsonb_typeof(p_row) <> 'object' then raise exception 'row must be an object'; end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_invoice_review_publish'));
  select * into r from public.ar_invoice_reviews where batch = p_row ->> 'batch' and doc_no = p_row ->> 'doc_no';
  if not found then
    insert into public.ar_invoice_reviews (batch, ord, supplier, doc_no, paper_date, total, photos, lines, notes)
    values (p_row ->> 'batch', nullif(p_row ->> 'ord', '')::int, p_row ->> 'supplier', p_row ->> 'doc_no', p_row ->> 'paper_date', (p_row ->> 'total')::numeric,
            coalesce(p_row -> 'photos', '[]'::jsonb), coalesce(p_row -> 'lines', '[]'::jsonb), v_notes)
    returning * into r;
    return jsonb_build_object('ok', true, 'id', r.id, 'status', r.status, 'created', true);
  end if;
  if r.status not in ('ready', 'held') then return jsonb_build_object('ok', false, 'id', r.id, 'status', r.status); end if;
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v_answers
    from jsonb_each(r.answers) e
   where exists (select 1 from jsonb_array_elements(v_notes) n where n ->> 'id' = e.key)
      -- his answers on a LINE (L<n> its public price, R<n> rejected, N<n> the new item's name) stay while the line with that number is still the same paper line;
      -- a new item's name goes when the line was linked to a card meanwhile
      or (e.key ~ '^[LRN][0-9]+$' and exists (
            select 1 from jsonb_array_elements(r.lines) o
              join jsonb_array_elements(coalesce(p_row -> 'lines', '[]'::jsonb)) l on l ->> 'n' = o ->> 'n' and l ->> 'paper' is not distinct from o ->> 'paper'
             where o ->> 'n' = substr(e.key, 2) and (left(e.key, 1) <> 'N' or nullif(l ->> 'id', '') is null)));
  update public.ar_invoice_reviews
     set ord = nullif(p_row ->> 'ord', '')::int, supplier = p_row ->> 'supplier', paper_date = p_row ->> 'paper_date', total = (p_row ->> 'total')::numeric,
         photos = coalesce(p_row -> 'photos', '[]'::jsonb), lines = coalesce(p_row -> 'lines', '[]'::jsonb), notes = v_notes, answers = v_answers, status = 'ready'
   where id = r.id;
  return jsonb_build_object('ok', true, 'id', r.id, 'status', 'ready', 'created', false);
end $function$;

create or replace function public.ar_store_place_order(p_name text, p_phone text, p_address text, p_notes text, p_items jsonb, p_rx text[] default null::text[])
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_lines jsonb := '[]'::jsonb; v_text jsonb := '[]'::jsonb; v_total numeric := 0; v_bad int := 0; v_n int; v_id bigint;
  v_nid int; v_ntext int; v_over jsonb;
  v_rx text[] := coalesce(p_rx, '{}'::text[]);
begin
  if exists (select 1 from public.ar_store_settings where id = 1 and not is_open) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  if v_phone ~ '^201[0-9]{9}$' then v_phone := substr(v_phone, 2); end if;
  if v_phone !~ '^01[0-9]{9}$' then return jsonb_build_object('ok', false, 'error', 'bad_phone'); end if;
  if char_length(btrim(coalesce(p_name, ''))) < 2 then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
  if char_length(btrim(coalesce(p_address, ''))) < 5 then return jsonb_build_object('ok', false, 'error', 'bad_address'); end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then return jsonb_build_object('ok', false, 'error', 'bad_items'); end if;
  v_n := jsonb_array_length(coalesce(p_items, '[]'::jsonb));
  if cardinality(v_rx) > 4 then return jsonb_build_object('ok', false, 'error', 'bad_rx'); end if;
  if cardinality(v_rx) > 0 and (select count(distinct o.name) from storage.objects o
        where o.bucket_id = 'ar-store-rx' and o.name = any(v_rx) and o.created_at > now() - interval '1 day') <> cardinality(v_rx) then
    return jsonb_build_object('ok', false, 'error', 'bad_rx');
  end if;
  if v_n > 30 or (v_n = 0 and cardinality(v_rx) = 0) then return jsonb_build_object('ok', false, 'error', 'bad_items'); end if;
  if (select count(*) from public.ar_store_orders where phone = v_phone and created_at > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  -- the number is only typed: a script with a new number every time would fill «طلبات الموقع». 40 orders in 10 minutes from everyone together is far above any real day
  if (select count(*) from public.ar_store_orders where created_at > now() - interval '10 minutes') >= 40 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;

  if v_n > 0 then
    select count(*) filter (where (e->>'id') ~ '^[0-9]{1,12}$'),
           count(*) filter (where e ? 'text' and not (e ? 'id'))
      into v_nid, v_ntext
      from jsonb_array_elements(p_items) e;
    if v_nid + v_ntext <> v_n or v_ntext > 10 then return jsonb_build_object('ok', false, 'error', 'bad_items'); end if;

    -- typed lines (not on the site): kept as text, no price
    if v_ntext > 0 then
      if exists (select 1 from jsonb_array_elements(p_items) e
                 where e ? 'text' and not (e ? 'id')
                   and char_length(regexp_replace(btrim(coalesce(e->>'text', '')), '\s+', ' ', 'g')) not between 2 and 120) then
        return jsonb_build_object('ok', false, 'error', 'bad_text');
      end if;
      select jsonb_agg(jsonb_build_object('name', regexp_replace(btrim(e->>'text'), '\s+', ' ', 'g'),
                                          'qty', least(greatest(coalesce((e->>'qty')::int, 1), 1), 20),
                                          'price', null, 'line_total', null, 'on_order', true, 'free_text', true))
        into v_text
        from jsonb_array_elements(p_items) e where e ? 'text' and not (e ? 'id');
    end if;

    if v_nid > 0 then
      with req as (
        select (e->>'id')::bigint as id, least(greatest(coalesce((e->>'qty')::int, 1), 1), 20) as qty
        from jsonb_array_elements(p_items) e where (e->>'id') ~ '^[0-9]{1,12}$'
      ), j as (
        select r.id, r.qty, i.name, i.price, (i.status = 'on_order') as later,
               (i.id is not null and i.is_listed and not i.hidden and not i.needs_rx
                and ((i.status = 'available' and i.price > 0) or i.status = 'on_order')) as ok
        from req r left join public.ar_store_items i on i.id = r.id
      )
      select count(*) filter (where not ok) + (v_nid - count(*)),
             jsonb_agg(case when later
                            then jsonb_build_object('id', id, 'name', name, 'qty', qty, 'price', null, 'line_total', null, 'on_order', true)
                            else jsonb_build_object('id', id, 'name', name, 'qty', qty, 'price', price, 'line_total', qty * price) end) filter (where ok),
             coalesce(sum(qty * price) filter (where ok and not later), 0)
      into v_bad, v_lines, v_total from j;
      if v_bad > 0 or v_lines is null then return jsonb_build_object('ok', false, 'error', 'item_not_available'); end if;

      -- more than the pharmacy has (2026-11-17) or more than the owner lets one order hold (2026-11-19, ar_store_items.max_per_order): the smaller of the two is the maximum.
      -- An item with no stock row has no stock limit here (the stock list can lag the item list by hours); «on order» items only have the owner's cap. A repeated id counts together.
      select jsonb_agg(jsonb_build_object('id', q.id, 'name', q.name, 'max', q.eff, 'cap', q.capped) order by q.id) into v_over
        from (select b.id, b.name, b.qty, least(b.boxes, b.cap) as eff, b.cap is not null and (b.boxes is null or b.cap < b.boxes) as capped
                from (select r.id, i.name, r.qty, i.max_per_order::int as cap,
                             nullif(case when i.status = 'available' then public.ar_store_boxes(s.packs, s.units) end, 0) as boxes
                        from (select (e->>'id')::bigint as id, sum(least(greatest(coalesce((e->>'qty')::int, 1), 1), 20)) as qty
                                from jsonb_array_elements(p_items) e where (e->>'id') ~ '^[0-9]{1,12}$' group by 1) r
                        join public.ar_store_items i on i.id = r.id
                        left join public.ar_stock s on s.item_id = r.id) b) q
       where q.eff is not null and q.qty > q.eff;
      if v_over is not null then return jsonb_build_object('ok', false, 'error', 'qty', 'items', v_over); end if;
    end if;
    v_lines := coalesce(v_lines, '[]'::jsonb) || coalesce(v_text, '[]'::jsonb);
  end if;

  insert into public.ar_store_orders (customer_name, phone, address, notes, items, total, rx_paths)
  values (left(btrim(p_name), 80), v_phone, left(btrim(p_address), 300), nullif(left(btrim(coalesce(p_notes, '')), 500), ''),
          coalesce(v_lines, '[]'::jsonb), coalesce(v_total, 0), v_rx)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'order_id', v_id, 'total', coalesce(v_total, 0), 'items', coalesce(v_lines, '[]'::jsonb), 'rx', cardinality(v_rx));
end $function$;
