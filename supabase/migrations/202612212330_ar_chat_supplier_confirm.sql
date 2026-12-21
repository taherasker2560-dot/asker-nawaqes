-- 202612212330_ar_chat_supplier_confirm (NOT applied yet: needs the owner's approval on the phone; apply BEFORE the page is merged)
-- ASKER: a warehouse's number typed on the messages page is not enough any more (review 2026-12-21; the owner's «أيوه، خلي الشات يطلب
-- تأكيد الأول»). Until now anyone who typed a number saved for a warehouse was that warehouse at once: its name was shown to him and what he
-- sent went to «الوارد».
--   1. A typed warehouse number opens a chat that WAITS (ar_chats.supplier_claim): he may send his list, it is kept, it does not go to
--      «الوارد», and the page is not told whose number it is. The owner answers once in «الرسايل»: «أيوه، هو المخزن» (ar_chat_make_supplier:
--      what waited goes to «الوارد») or «لأ، مش هو» (ar_chat_not_supplier: a customer's chat like any other).
--   2. The answer is for that phone only: another phone that types the same number is asked about on its own.
--   Chats already open as a warehouse's stay as they are.
-- Functions: the live definitions of 2026-12-21 + these changes only.
-- Rollback: 202611180200's ar_chat_open, 202611141400's ar_chat_read and ar_chat_make_supplier, 202611231500's ar_chat_send again;
--   drop function public.ar_chat_not_supplier(uuid); alter table public.ar_chats drop column supplier_claim;

alter table public.ar_chats add column if not exists supplier_claim text
  references public.ar_suppliers (name) on update cascade on delete set null;

-- «لأ، مش هو» (owner only): a customer's chat like any other
create or replace function public.ar_chat_not_supplier(p_chat uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_n int;
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then
    raise exception 'owner only' using errcode = '42501';
  end if;
  update public.ar_chats set supplier_claim = null, name = 'من رقم ' || coalesce(phone, '؟') where id = p_chat and supplier is null and supplier_claim is not null;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', v_n = 1);
end $function$;
revoke all on function public.ar_chat_not_supplier(uuid) from public;
revoke all on function public.ar_chat_not_supplier(uuid) from anon;
grant execute on function public.ar_chat_not_supplier(uuid) to authenticated;

create or replace function public.ar_chat_open(p_secret text DEFAULT NULL::text, p_token text DEFAULT NULL::text, p_name text DEFAULT NULL::text, p_phone text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_chat public.ar_chats%rowtype; v_cust bigint; v_name text; v_phone text; v_sup text; v_mid bigint; v_mname text;
  v_new text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if p_secret ~ '^[0-9a-f]{64}$' then
    select * into v_chat from public.ar_chats where secret = p_secret;
    if found then return jsonb_build_object('ok', true, 'secret', v_chat.secret, 'name', case when v_chat.supplier_claim is null then v_chat.name end, 'linked', v_chat.customer_id is not null,
                                               'supplier', v_chat.supplier, 'pending', v_chat.supplier_claim is not null); end if;
  end if;
  if p_token ~ '^[0-9a-f]{64}$' then
    select r.customer_id, r.member_id, r.member_name into v_cust, v_mid, v_mname from public.ar_member_resolve(p_token) r;
    if v_cust is null then return jsonb_build_object('ok', false, 'error', 'link'); end if;
    select c.name into v_name from public.ar_customers c where c.id = v_cust;
    if v_name is null then return jsonb_build_object('ok', false, 'error', 'link'); end if;
    if v_mid is not null then
      -- a house member: his own chat, named for the pharmacy «<he> (أهل <the owner>)» (never the owner's chat: its messages are the owner's)
      select * into v_chat from public.ar_chats where member_id = v_mid;
      if found then return jsonb_build_object('ok', true, 'secret', v_chat.secret, 'name', v_chat.name, 'linked', false); end if;
      v_name := left(v_mname || ' (أهل ' || v_name || ')', 120);
      insert into public.ar_chats (secret, member_id, name) values (v_new, v_mid, v_name);
      return jsonb_build_object('ok', true, 'secret', v_new, 'name', v_name, 'linked', false);
    end if;
    select * into v_chat from public.ar_chats where customer_id = v_cust;
    if found then return jsonb_build_object('ok', true, 'secret', v_chat.secret, 'name', v_chat.name, 'linked', true); end if;
    select case when p.phone ~ '^201[0-9]{9}$' then substr(p.phone, 2) end into v_phone
      from public.ar_customer_phones p where p.customer_id = v_cust order by p.updated_at limit 1;
    insert into public.ar_chats (secret, customer_id, name, phone) values (v_new, v_cust, left(v_name, 120), v_phone);
    return jsonb_build_object('ok', true, 'secret', v_new, 'name', v_name, 'linked', true);
  end if;
  v_name := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_phone := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  if v_phone ~ '^201[0-9]{9}$' then v_phone := substr(v_phone, 2); end if;
  if v_phone !~ '^01[0-9]{9}$' then return jsonb_build_object('ok', false, 'error', 'bad_phone'); end if;
  v_sup := public.ar_supplier_of(v_phone);
  if v_sup is null then
    if v_name = '' then return jsonb_build_object('ok', false, 'error', 'need_name'); end if;
    if char_length(v_name) not between 2 and 60 then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
  end if;
  -- no flood of new chats: 10 a day for one number, 30 every 10 minutes for everyone (the page: «جرب تاني بعد شوية»)
  if (select count(*) from public.ar_chats where phone = v_phone and created_at > now() - interval '1 day') >= 10
     or (select count(*) from public.ar_chats where created_at > now() - interval '10 minutes') >= 30 then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  -- a warehouse's number typed here proves nothing (anyone may know it): the chat waits for the owner's word, and the page is not told whose number it is
  insert into public.ar_chats (secret, name, phone, supplier_claim) values (v_new, case when v_sup is null then v_name else left(v_sup, 100) || ' (لسه ما اتأكدش)' end, v_phone, v_sup);
  return jsonb_build_object('ok', true, 'secret', v_new, 'name', case when v_sup is null then v_name end, 'linked', false, 'supplier', null, 'pending', v_sup is not null);
end $function$;

create or replace function public.ar_chat_read(p_secret text, p_after bigint DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid; v_name text; v_sup text; v_claim text; v_msgs jsonb;
begin
  if p_secret is null or p_secret !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'error', 'chat'); end if;
  select id, name, supplier, supplier_claim into v_id, v_name, v_sup, v_claim from public.ar_chats where secret = p_secret;
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'chat'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'at', m.at, 'sender', m.sender, 'kind', m.kind, 'body', m.body,
                                               'seconds', m.seconds) order by m.id), '[]'::jsonb)
    into v_msgs
    from (select * from public.ar_chat_messages x where x.chat_id = v_id and x.id > coalesce(p_after, 0) order by x.id limit 300) m;
  return jsonb_build_object('ok', true, 'name', case when v_claim is null then v_name end, 'supplier', v_sup, 'pending', v_claim is not null, 'messages', v_msgs);
end $function$;

create or replace function public.ar_chat_send(p_secret text, p_kind text, p_body text DEFAULT NULL::text, p_media text DEFAULT NULL::text, p_seconds integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid; v_sup text; v_body text := nullif(btrim(coalesce(p_body, '')), ''); v_msg bigint; v_anon boolean; v_claim text;
begin
  if p_secret is null or p_secret !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'error', 'chat'); end if;
  select id, supplier, (customer_id is null and supplier is null and member_id is null), supplier_claim into v_id, v_sup, v_anon, v_claim from public.ar_chats where secret = p_secret;
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'chat'); end if;
  if p_kind is null or p_kind not in ('text', 'photo', 'voice', 'file') or (p_kind = 'file' and v_sup is null and v_claim is null) then
    return jsonb_build_object('ok', false, 'error', 'bad_kind');
  end if;
  if p_kind = 'text' and (v_body is null or char_length(v_body) > 2000) then return jsonb_build_object('ok', false, 'error', 'bad_text'); end if;
  if p_kind <> 'text' then
    if p_media is null or p_media !~ ('^c/[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9a-f-]{36}\.'
                                      || case p_kind when 'voice' then 'wav' when 'file' then '(pdf|xlsx|xls)' else '(jpg|png|webp)' end || '$')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'ar-chat' and o.name = p_media and o.created_at > now() - interval '1 hour')
       or exists (select 1 from public.ar_chat_messages m where m.media = p_media) then
      return jsonb_build_object('ok', false, 'error', 'bad_media');
    end if;
    if p_kind = 'voice' and (p_seconds is null or p_seconds not between 1 and 180) then return jsonb_build_object('ok', false, 'error', 'bad_media'); end if;
    if p_kind = 'voice' then v_body := null; end if; -- the words come from asker-chat, never from the page
    if p_kind = 'file' then v_body := nullif(btrim(left(regexp_replace(coalesce(v_body, ''), '[<>\r\n\t]+', ' ', 'g'), 120)), ''); end if;
  end if;
  -- no flood: 20 messages every 5 minutes in one chat (a warehouse: 60, a list can be many photos)
  if (select count(*) from public.ar_chat_messages where chat_id = v_id and sender = 'customer' and at > now() - interval '5 minutes')
     >= (case when v_sup is null then 20 else 60 end) then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  -- a global cap for the chats nobody vouches for (not linked to a customer, not a warehouse, not a house member): 60 messages every 10 minutes
  -- all together (review 2026-11-23 security-4: strangers filling the free database). The most ever seen in 10 minutes is 4.
  if v_anon and (select count(*) from public.ar_chat_messages m join public.ar_chats c on c.id = m.chat_id
                  where m.sender = 'customer' and m.at > now() - interval '10 minutes'
                    and c.customer_id is null and c.supplier is null and c.member_id is null) >= 60 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  insert into public.ar_chat_messages (chat_id, sender, kind, body, media, seconds)
  values (v_id, 'customer', p_kind, left(v_body, 2000), case when p_kind = 'text' then null else p_media end, case when p_kind = 'voice' then p_seconds end)
  returning id into v_msg;
  update public.ar_chats set last_at = now(), last_from = 'customer',
    waiting = case when v_sup is null then waiting + 1 else 0 end,
    last_text = left(case p_kind when 'photo' then '📷 صورة' when 'voice' then '🎤 فويس' when 'file' then '📄 ' || coalesce(v_body, 'ملف') else v_body end, 200)
   where id = v_id;
  return jsonb_build_object('ok', true, 'id', v_msg);
end $function$;

create or replace function public.ar_chat_make_supplier(p_chat uuid, p_supplier text DEFAULT NULL::text, p_new text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_c public.ar_chats%rowtype; v_name text; v_have text; v_wa text;
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then
    raise exception 'owner only' using errcode = '42501';
  end if;
  select * into v_c from public.ar_chats where id = p_chat;
  if not found then return jsonb_build_object('ok', false, 'error', 'chat'); end if;
  if v_c.customer_id is not null or v_c.phone is null then return jsonb_build_object('ok', false, 'error', 'not_cash'); end if;
  v_wa := '2' || v_c.phone;
  if nullif(btrim(coalesce(p_new, '')), '') is not null then
    v_name := left(regexp_replace(btrim(p_new), '\s+', ' ', 'g'), 80);
    if char_length(v_name) < 2 then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
    if exists (select 1 from public.ar_suppliers where name = v_name) then return jsonb_build_object('ok', false, 'error', 'exists'); end if;
    insert into public.ar_suppliers (name, phone) values (v_name, v_wa);
  else
    select name, phone into v_name, v_have from public.ar_suppliers where name = p_supplier;
    if v_name is null then return jsonb_build_object('ok', false, 'error', 'supplier'); end if;
    if v_have is null then
      update public.ar_suppliers set phone = v_wa, updated_at = now() where name = v_name;
    elsif v_have <> v_wa then
      insert into public.ar_supplier_phones (phone, supplier) values (v_wa, v_name)
      on conflict (phone) do update set supplier = excluded.supplier, added_at = now();
    end if;
  end if;
  -- this chat only (it was: every chat of the number): another phone that typed the same number is asked about on its own
  update public.ar_chats set supplier = v_name, name = case when supplier_claim is null then name else left(v_name, 120) end, supplier_claim = null, waiting = 0 where id = p_chat;
  return jsonb_build_object('ok', true, 'supplier', v_name, 'secret', v_c.secret);
end $function$;
