-- 202612082300_agza_gaps_faster — أجزا (2026-12-08): «فجوات الترقيم» أسرع على الدفتر الحقيقي (أول تجربة: الشاشة ~11 ثانية والتنبيه ~3).
--   الشاشة: عدّ لكل نوع وسنة الأول (العدد = آخر رقم؟)، والترتيب رقم رقم (lag) بس للسنين اللي فيها نقص. الدفتر السليم = عدّة واحدة.
--   التنبيه (كل دخول): السنة دي واللي قبلها بس (بفهرس يوم الصيدلية). السنين الأقدم اتنقلت من فارما فلاي ومقفولة (sales_locked)،
--     ولو حصل فيها حاجة الشاشة نفسها بتبيّنها.
-- الرجوع: ph.number_gaps(jsonb) و ph.gap_alert() من 202612082200.

create or replace function ph.number_gaps(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  with agg as (
    select kind, yr, count(*) as cnt, max(n) as mx
    from (select 'sale' as kind, split_part(s.no, '-', 2)::integer as yr, split_part(s.no, '-', 3)::integer as n from ph.sales s where s.no like 'S-%'
          union all
          select 'return', split_part(r.no, '-', 2)::integer, split_part(r.no, '-', 3)::integer from ph.sale_returns r where r.no like 'SR-%') d
    group by 1, 2
  ),
  counters as (
    select case doc_type when 'S' then 'sale' else 'return' end as kind, year::integer as yr, max(last_no) as last_no
    from ph.doc_counters where doc_type in ('S', 'SR') group by 1, 2
  ),
  -- نوع وسنة فيهم نقص: العدد أقل من آخر رقم (في الدفتر أو في العدّاد)
  bad as materialized (
    select coalesce(a.kind, c.kind) as kind, coalesce(a.yr, c.yr) as yr, coalesce(a.mx, 0) as mx, coalesce(c.last_no, 0) as last_no
    from agg a full join counters c on c.kind = a.kind and c.yr = a.yr
    where coalesce(a.cnt, 0) < greatest(coalesce(a.mx, 0), coalesce(c.last_no, 0))
  ),
  docs as materialized (
    select 'sale' as kind, b.yr, split_part(s.no, '-', 3)::integer as n, s.no, s.at
    from bad b join ph.sales s on s.no like 'S-' || b.yr || '-%' where b.kind = 'sale'
    union all
    select 'return', b.yr, split_part(r.no, '-', 3)::integer, r.no, r.at
    from bad b join ph.sale_returns r on r.no like 'SR-' || b.yr || '-%' where b.kind = 'return'
  ),
  seq as (
    select d.*, lag(d.n) over w as pn, lag(d.no) over w as pno, lag(d.at) over w as pat
    from docs d window w as (partition by d.kind, d.yr order by d.n)
  ),
  last_doc as (
    select distinct on (kind, yr) kind, yr, n, no, at from docs order by kind, yr, n desc
  ),
  gaps as (
    select kind, yr, coalesce(pn, 0) + 1 as gap_from, n - 1 as gap_to, pno as before_no, pat as before_at, no as after_no, at as after_at
    from seq where n - coalesce(pn, 0) > 1
    union all
    select b.kind, b.yr, b.mx + 1, b.last_no, l.no, l.at, null, null
    from bad b left join last_doc l on l.kind = b.kind and l.yr = b.yr
    where b.last_no > b.mx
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

create or replace function ph.gap_alert() returns jsonb
language sql stable security definer set search_path = '' as $$
  with since as (select make_date(extract(year from ph.business_day())::integer - 1, 1, 1) as d),
  agg as (
    select t, y, count(*) as cnt, max(n) as mx
    from (select 'S' as t, split_part(s.no, '-', 2)::integer as y, split_part(s.no, '-', 3)::integer as n
          from ph.sales s, since where s.business_day >= since.d and s.no like 'S-%'
          union all
          select 'SR', split_part(r.no, '-', 2)::integer, split_part(r.no, '-', 3)::integer
          from ph.sale_returns r, since where r.business_day >= since.d and r.no like 'SR-%') d
    where y >= extract(year from (select d from since))
    group by 1, 2
  ),
  counters as (
    select doc_type as t, year::integer as y, max(last_no) as last_no from ph.doc_counters, since
    where doc_type in ('S', 'SR') and year >= extract(year from since.d) group by 1, 2
  )
  select case when ph.has_role(array['owner', 'manager']) then jsonb_build_object(
    'agza', (select coalesce(sum(greatest(coalesce(c.last_no, 0), coalesce(x.mx, 0)) - coalesce(x.cnt, 0)), 0)
             from agg x full join counters c on c.t = x.t and c.y = x.y),
    'pf_week', (select count(*) from ph.pf_ticket_gaps where coalesce(after_at, before_at) >= now() - interval '7 days'))
  end
$$;
