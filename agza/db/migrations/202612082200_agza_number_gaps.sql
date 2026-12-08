-- 202612082200_agza_number_gaps — أجزا (2026-12-08): «فجوات الترقيم» للبيع والمرتجع (طلبه: «عايز حوار فجوات الترقيم ده تطبقه لي
-- على المرتجع وعلى البيع، علشان خاطر لو في بيعة سقطت ولا حاجة»). قراية بس، للمالك والمدير.
--   ترقيم أجزا (S-سنة-مسلسل للبيع، SR-سنة-مسلسل للمرتجع): الرقم بيتاخد جوه نفس عملية الحفظ (ph.next_doc_no)، فالحفظ اللي فشل
--     مابيسيبش فجوة، وأجزا مابيمسحش فاتورة. رقم ناقص هنا = مستند اتشال من الدفتر بعد ما اتحفظ. بيتحسب كل مرة من الدفتر نفسه.
--   تذاكر فارما فلاي (posTickets): رقم واحد متسلسل للبيع والمرتجع والتحصيل، وفارما فلاي مابيمسحش تذكرة، فالرقم الناقص = تذكرة
--     اتاخد رقمها وماتحفظتش (غالبًا الكهربا قطعت قبل الحفظ، زي ما قال الباشمهندس؛ Hub\SALES_AUDIT_STUDY.md). بتتحسب وقت النقل من
--     كل أرقام posTickets، مش من اللي اتنقل بس: «missing_numbers» القديمة كانت بتعدّ كمان أرقام تذاكر أجزا مابينقلهاش (زي التذاكر
--     الصفر)، فكانت بتطلّع فجوات أكتر من الحقيقة بكتير؛ ph.import_ticket_gaps بيحط مكانها الرقم الحقيقي.
-- الرجوع: drop function ph.number_gaps(jsonb), ph.gap_alert(), ph.import_ticket_gaps(); drop table ph.pf_ticket_gaps, stage.ticket_gaps;
--   delete from ph.menu_rpcs where path = 'rpc/number_gaps';

create table stage.ticket_gaps (gap_from bigint, gap_to bigint, before_at timestamp, after_at timestamp);

create table ph.pf_ticket_gaps (
  gap_from  bigint primary key,
  gap_to    bigint not null check (gap_to >= gap_from),
  before_at timestamptz,            -- وقت التذكرة اللي قبلها
  after_at  timestamptz             -- وقت التذكرة اللي بعدها
);
alter table ph.pf_ticket_gaps enable row level security;
revoke all on ph.pf_ticket_gaps from public, anon, authenticated;

-- النقل (بعد ph.import_history): فجوات تذاكر فارما فلاي، ومكان «missing_numbers» القديمة الرقم الحقيقي
create function ph.import_ticket_gaps() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_tz  text := (select time_zone from ph.settings where id = 1);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  delete from ph.pf_ticket_gaps;
  insert into ph.pf_ticket_gaps (gap_from, gap_to, before_at, after_at)
  select gap_from, max(gap_to), min(before_at) at time zone v_tz, min(after_at) at time zone v_tz
  from stage.ticket_gaps where gap_from > 0 and gap_to >= gap_from group by gap_from;
  delete from ph.import_issues where run_id = v_run and kind = 'missing_numbers';
  insert into ph.import_issues (run_id, kind, ref, detail)
  select v_run, 'missing_numbers', 'tickets',
         jsonb_build_object('missing', sum(gap_to - gap_from + 1), 'gaps', count(*),
                            'first', (array_agg(gap_from || case when gap_to > gap_from then '..' || gap_to else '' end order by gap_from))[1:10])
  from ph.pf_ticket_gaps
  having count(*) > 0;
  select jsonb_build_object('gaps', count(*), 'missing', coalesce(sum(gap_to - gap_from + 1), 0),
                            'last_at', max(coalesce(after_at, before_at)))
  into v_out from ph.pf_ticket_gaps;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('ticket_gaps', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_ticket_gaps() from public, anon, authenticated;

-- ------------------------------------------------------------------ «فجوات الترقيم»
-- agza: كل رقم ناقص في البيع أو المرتجع (بين رقمين، أو من أول السنة، أو بعد آخر مستند والعدّاد أدّى أرقام بعده)
-- pf: تذاكر فارما فلاي اللي ضاعت. الأحدث الأول.
create function ph.number_gaps(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  with docs as materialized (
    select 'sale' as kind, split_part(s.no, '-', 2)::integer as yr, split_part(s.no, '-', 3)::integer as n, s.no, s.at
    from ph.sales s where s.no ~ '^S-[0-9]{4}-[0-9]{1,9}$'
    union all
    select 'return', split_part(r.no, '-', 2)::integer, split_part(r.no, '-', 3)::integer, r.no, r.at
    from ph.sale_returns r where r.no ~ '^SR-[0-9]{4}-[0-9]{1,9}$'
  ),
  seq as (
    select d.*, lag(d.n) over w as pn, lag(d.no) over w as pno, lag(d.at) over w as pat
    from docs d window w as (partition by d.kind, d.yr order by d.n)
  ),
  last_doc as (
    select distinct on (kind, yr) kind, yr, n, no, at from docs order by kind, yr, n desc
  ),
  counters as (
    select case doc_type when 'S' then 'sale' else 'return' end as kind, year::integer as yr, max(last_no) as last_no
    from ph.doc_counters where doc_type in ('S', 'SR') group by 1, 2
  ),
  gaps as (
    select kind, yr, coalesce(pn, 0) + 1 as gap_from, n - 1 as gap_to, pno as before_no, pat as before_at, no as after_no, at as after_at
    from seq where n - coalesce(pn, 0) > 1
    union all
    select c.kind, c.yr, coalesce(l.n, 0) + 1, c.last_no, l.no, l.at, null, null
    from counters c left join last_doc l on l.kind = c.kind and l.yr = c.yr
    where c.last_no > coalesce(l.n, 0)
  )
  select jsonb_build_object(
    'agza', coalesce((select jsonb_agg(jsonb_build_object('kind', g.kind, 'year', g.yr, 'from', g.gap_from, 'to', g.gap_to,
                                                          'before_no', g.before_no, 'before_at', g.before_at,
                                                          'after_no', g.after_no, 'after_at', g.after_at)
                                       order by coalesce(g.after_at, g.before_at) desc nulls last, g.kind, g.gap_from desc)
                      from (select * from gaps order by coalesce(after_at, before_at) desc nulls last limit 2000) g), '[]'),
    'counts', (select jsonb_build_object(
                 'sale', coalesce(sum(gap_to - gap_from + 1) filter (where kind = 'sale'), 0),
                 'return', coalesce(sum(gap_to - gap_from + 1) filter (where kind = 'return'), 0))
               from gaps),
    'pf', coalesce((select jsonb_agg(jsonb_build_object('from', x.gap_from, 'to', x.gap_to, 'before_at', x.before_at, 'after_at', x.after_at)
                                     order by x.gap_from desc)
                    from (select * from ph.pf_ticket_gaps order by gap_from desc limit 2000) x), '[]'),
    'pf_missing', (select coalesce(sum(gap_to - gap_from + 1), 0) from ph.pf_ticket_gaps),
    'today', ph.business_day()
  ) into v_res;
  return v_res;
end $$;
comment on function ph.number_gaps(jsonb) is 'فجوات الترقيم: الأرقام الناقصة في البيع والمرتجع، وتذاكر فارما فلاي اللي ضاعت قبل الحفظ';
revoke all on function ph.number_gaps(jsonb) from public, anon;
grant execute on function ph.number_gaps(jsonb) to authenticated;

-- تنبيه الشاشة الرئيسية (خفيف: عدّ بس): أرقام ناقصة في ترقيم أجزا، وتذاكر فارما فلاي اللي ضاعت آخر 7 أيام. لغير المالك والمدير: null
create function ph.gap_alert() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when ph.has_role(array['owner', 'manager']) then jsonb_build_object(
    'agza', (select coalesce(sum(greatest(coalesce(c.last_no, 0), coalesce(x.mx, 0)) - coalesce(x.cnt, 0)), 0)
             from (select left(no, strpos(no, '-') - 1) as t, split_part(no, '-', 2) as y, count(*) as cnt, max(split_part(no, '-', 3)::integer) as mx
                   from (select no from ph.sales where no ~ '^S-[0-9]{4}-[0-9]{1,9}$'
                         union all select no from ph.sale_returns where no ~ '^SR-[0-9]{4}-[0-9]{1,9}$') d group by 1, 2) x
             full join (select doc_type as t, year::text as y, max(last_no) as last_no from ph.doc_counters where doc_type in ('S', 'SR') group by 1, 2) c
               on c.t = x.t and c.y = x.y),
    'pf_week', (select count(*) from ph.pf_ticket_gaps where coalesce(after_at, before_at) >= now() - interval '7 days'))
  end
$$;
revoke all on function ph.gap_alert() from public, anon;
grant execute on function ph.gap_alert() to authenticated;

insert into ph.menu_rpcs (path, keys) values ('rpc/number_gaps', '{gaps}');
