-- 202612107700_agza_admin_tools — أجزا (2026-12-10): «ادوات ادارية للصيانة» (Shift+Ctrl+F1) زي فارما فلاي (AdminUtilities).
--   شباك فارما فلاي قايمة عمليات بكلمة سر؛ في أجزا للمالك بس، وكل عملية من قايمته يا بتشتغل يا بتقول ليه مش في أجزا.
--   اللي بيشتغل هنا:
--     «عمل تحديث لبيانات للبرنامج»: ph.admin_refresh_stats() بيحدّث إحصائيات جداول الدفتر (ANALYZE) اللي البحث والتقارير ماشيين عليها.
--     «تعديل ارقام الموبايلات المسجلة حسب الانظمة الجديدة»: ph.admin_mobiles(apply) زي تعديل 2011 في مصر (010→0100، 016→0106،
--       019→0109، 012→0122، 017→0127، 018→0128، 011→0111، 014→0114): بيوري الأرقام القديمة الأول، والتعديل بسؤال.
--       الرقم المحلي (10 أرقام) أو الدولي (20 + 9 أرقام). عميل رقمه الجديد موجود لعميل تاني بيتساب ويتعد.
--     «محاولة تعديل الارصدة السالبة»: ph.fix_negative_batches() اللي موجودة (الخروج Ctrl+Q).
-- الرجوع: drop function ph.admin_mobiles(boolean), ph.admin_refresh_stats(), ph.mobile_2011(text);
--   delete from ph.menu_rpcs where path in ('rpc/admin_mobiles', 'rpc/admin_refresh_stats').

-- الرقم القديم ← الجديد، أو null لو مش رقم موبايل قديم. المسافات والشَرط بتتشال
create function ph.mobile_2011(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  d    text := regexp_replace(coalesce(p, ''), '[\s-]', '', 'g');
  intl boolean := false;
  k    text;
  j    text;
begin
  if d ~ '^\+?201[0-9]{8}$' then intl := true; d := '0' || right(d, 9); end if;   -- (+)201Kxxxxxxx ← 01Kxxxxxxx
  if d !~ '^01[0-9]{8}$' then return null; end if;
  k := substr(d, 3, 1);
  j := case when k in ('0', '6', '9') then '0' when k in ('2', '7', '8') then '2' when k in ('1', '4') then '1' end;
  if j is null then return null; end if;
  d := '01' || j || k || right(d, 7);
  return case when intl then '2' || d else d end;
end $$;

create function ph.admin_refresh_stats() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t text; n integer := 0; v_t0 timestamptz := clock_timestamp();
begin
  perform ph.require_role(array['owner']);
  for t in select c.relname from pg_catalog.pg_class c join pg_catalog.pg_namespace s on s.oid = c.relnamespace
           where s.nspname = 'ph' and c.relkind in ('r', 'p') order by c.relname loop
    execute format('analyze ph.%I', t);
    n := n + 1;
  end loop;
  return jsonb_build_object('tables', n, 'ms', round(extract(epoch from clock_timestamp() - v_t0) * 1000));
end $$;

create function ph.admin_mobiles(p_apply boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_list jsonb; v_count integer; v_skip integer;
begin
  perform ph.require_role(array['owner']);
  with x as (
    select 1 as o, 'عميل' as kind, c.name as who, c.phone as old, ph.mobile_2011(c.phone) as new,
           exists (select 1 from ph.customers y where y.phone = ph.mobile_2011(c.phone)) as taken
      from ph.customers c where ph.mobile_2011(c.phone) is not null
    union all select 1, 'عميل', c.name, p, ph.mobile_2011(p), false from ph.customers c, unnest(c.other_phones) p where ph.mobile_2011(p) is not null
    union all select 2, 'مورد', s.name, s.phone, ph.mobile_2011(s.phone), false from ph.suppliers s where ph.mobile_2011(s.phone) is not null
    union all select 2, 'مورد', s.name, p, ph.mobile_2011(p), false from ph.suppliers s, unnest(s.phones) p where ph.mobile_2011(p) is not null
    union all select 3, 'مندوب', r.chat_name, r.phone, ph.mobile_2011(r.phone), false from ph.supplier_reps r where ph.mobile_2011(r.phone) is not null
    union all select 4, 'موظف', e.name, e.phone, ph.mobile_2011(e.phone), false from ph.employees e where ph.mobile_2011(e.phone) is not null
    union all select 4, 'موظف', e.name, p, ph.mobile_2011(p), false from ph.employees e, unnest(e.phones) p where ph.mobile_2011(p) is not null
    union all select 5, 'دليل التليفونات', pp.name, t.tel, ph.mobile_2011(t.tel), false
      from ph.phone_numbers t join ph.phone_people pp on pp.id = t.person_id where ph.mobile_2011(t.tel) is not null)
  select count(*), count(*) filter (where x.taken),
         coalesce(jsonb_agg(jsonb_build_object('kind', x.kind, 'who', x.who, 'old', x.old, 'new', x.new, 'taken', x.taken) order by x.o, x.who, x.old), '[]'::jsonb)
    into v_count, v_skip, v_list from x;
  if p_apply and v_count > 0 then
    update ph.customers c set phone = ph.mobile_2011(c.phone)
     where ph.mobile_2011(c.phone) is not null and not exists (select 1 from ph.customers y where y.phone = ph.mobile_2011(c.phone));
    update ph.customers c set other_phones = (select array_agg(coalesce(ph.mobile_2011(u.p), u.p) order by u.o) from unnest(c.other_phones) with ordinality u(p, o))
     where exists (select 1 from unnest(c.other_phones) p where ph.mobile_2011(p) is not null);
    update ph.suppliers s set phone = ph.mobile_2011(s.phone) where ph.mobile_2011(s.phone) is not null;
    update ph.suppliers s set phones = (select array_agg(coalesce(ph.mobile_2011(u.p), u.p) order by u.o) from unnest(s.phones) with ordinality u(p, o))
     where exists (select 1 from unnest(s.phones) p where ph.mobile_2011(p) is not null);
    update ph.supplier_reps r set phone = ph.mobile_2011(r.phone) where ph.mobile_2011(r.phone) is not null;
    update ph.employees e set phone = ph.mobile_2011(e.phone) where ph.mobile_2011(e.phone) is not null;
    update ph.employees e set phones = (select array_agg(coalesce(ph.mobile_2011(u.p), u.p) order by u.o) from unnest(e.phones) with ordinality u(p, o))
     where exists (select 1 from unnest(e.phones) p where ph.mobile_2011(p) is not null);
    update ph.phone_numbers t set tel = ph.mobile_2011(t.tel) where ph.mobile_2011(t.tel) is not null;
  end if;
  return jsonb_build_object('count', v_count, 'taken', v_skip, 'applied', case when p_apply then v_count - v_skip else 0 end,
                            'list', case when p_apply then '[]'::jsonb else v_list end);
end $$;

comment on function ph.admin_mobiles(boolean) is '«تعديل ارقام الموبايلات المسجلة حسب الانظمة الجديدة» زي فارما فلاي: الأرقام القديمة (2011) للنظام الجديد';
revoke all on function ph.mobile_2011(text), ph.admin_refresh_stats(), ph.admin_mobiles(boolean) from public, anon;
grant execute on function ph.admin_refresh_stats(), ph.admin_mobiles(boolean) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/admin_refresh_stats', '{admintools}'), ('rpc/admin_mobiles', '{admintools}');
