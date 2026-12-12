-- 202612121000_agza_exchange_customer — أجزا (2026-12-12): «مبيعات آجلة مع الاستبدال» و«مديونية عميل تبادل» زي فارما فلاي
--   (PosCreditExchange / PosCreditExchangeBalance، ونوع الفاتورة «آجل مع التبادل»): عميل آجل بياخد بضاعة على حسابه ويرجّع بضاعة بدلها.
--   الحركة بتتسجل على «عملية تبادل» خاصة بالعميل (ph.exchanges.customer_id): اللي بياخده «خروج بضائع» واللي بيرجّعه «دخول بضائع»،
--   و«مديونية التبادل» = المنصرف − المستلم في عمليته المفتوحة، لوحدها بعيد عن مديونية الآجل العادية (زي فارما فلاي).
--   العملية بتتعمل لوحدها أول مرة باسم العميل، وعملية مفتوحة واحدة بس لكل عميل؛ «انهاء عملية التبادل» (Ctrl+K) بيقفلها زي أي عملية،
--   وأول حركة بعدها بتفتح له عملية جديدة. للمالك والمدير اللي «يمكنه اجراء عمليات تبادل».
-- الرجوع: drop function ph.customer_exchange(jsonb), ph.customer_exchange_debt(bigint); drop index ph.exchanges_open_customer;
--   alter table ph.exchanges drop column customer_id; ph.exchange_list من 202612090300 و ph.menu_gate من 202612111100 تاني؛
--   delete from ph.menu_rpcs where path in ('rpc/customer_exchange', 'rpc/customer_exchange_debt');

alter table ph.exchanges add column customer_id bigint references ph.customers (id);
create unique index exchanges_open_customer on ph.exchanges (customer_id) where customer_id is not null and not settled;

-- الشاشة الرئيسية (Ctrl+K) و«اختيار حساب تبادل» (K): زي ما هي + العميل لو العملية بتاعة عميل آجل
create or replace function ph.exchange_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'settled', e.settled, 'settled_at', e.settled_at,
             'out_total', coalesce(d.out_total, 0), 'in_total', coalesce(d.in_total, 0), 'docs', coalesce(d.n, 0), 'last_at', d.last_at,
             'customer_id', e.customer_id, 'customer', c.name)
             order by e.settled, coalesce(d.last_at, e.created_at) desc, e.id desc)
    from ph.exchanges e
    left join ph.customers c on c.id = e.customer_id
    left join (select x.exchange_id, count(*) as n, max(x.at) as last_at,
                      sum(x.total) filter (where x.direction = 'out') as out_total,
                      sum(x.total) filter (where x.direction = 'in') as in_total
               from ph.exchange_docs x group by 1) d on d.exchange_id = e.id), '[]'::jsonb);
end $$;

-- «مبيعات آجلة مع الاستبدال»: عملية العميل المفتوحة (أو جديدة باسمه) بالمنصرف والمستلم لحد دلوقتي. {"customer_id"}
create function ph.customer_exchange(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c      ph.customers;
  e      ph.exchanges;
  v_out  numeric;
  v_in   numeric;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into c from ph.customers x where x.id = nullif(p ->> 'customer_id', '')::bigint;
  if not found then raise exception 'اختار العميل'; end if;
  if not c.active then raise exception 'العميل ده موقوف: %', c.name; end if;
  insert into ph.exchanges (name, customer_id) values (left('آجل مع الاستبدال: ' || c.name, 80), c.id)
  on conflict (customer_id) where customer_id is not null and not settled do nothing;
  select * into e from ph.exchanges x where x.customer_id = c.id and not x.settled;
  select coalesce(sum(d.total) filter (where d.direction = 'out'), 0), coalesce(sum(d.total) filter (where d.direction = 'in'), 0)
  into v_out, v_in from ph.exchange_docs d where d.exchange_id = e.id;
  return jsonb_build_object('id', e.id, 'name', e.name, 'customer_id', c.id, 'customer', c.name,
                            'out_total', v_out, 'in_total', v_in, 'debt', v_out - v_in);
end $$;

-- «مديونية عميل تبادل»: عملياته (المفتوحة الأول) بالمنصرف والمستلم والخصم، والمديونية = المنصرف − المستلم في المفتوحة
create function ph.customer_exchange_debt(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c ph.customers;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into c from ph.customers x where x.id = p_id;
  if not found then raise exception 'العميل مش موجود'; end if;
  return jsonb_build_object('customer_id', c.id, 'customer', c.name,
    'debt', coalesce((select sum(t.out_total - t.in_total) from (
              select coalesce(sum(d.total) filter (where d.direction = 'out'), 0) as out_total,
                     coalesce(sum(d.total) filter (where d.direction = 'in'), 0) as in_total
              from ph.exchanges e left join ph.exchange_docs d on d.exchange_id = e.id
              where e.customer_id = c.id and not e.settled group by e.id) t), 0),
    'ops', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'settled', e.settled, 'settled_at', e.settled_at,
               'out_total', coalesce(d.out_total, 0), 'in_total', coalesce(d.in_total, 0),
               'out_discount', e.out_discount, 'in_discount', e.in_discount, 'difference', e.difference,
               'docs', coalesce(d.n, 0), 'last_at', d.last_at)
               order by e.settled, coalesce(d.last_at, e.created_at) desc, e.id desc)
      from ph.exchanges e
      left join (select x.exchange_id, count(*) as n, max(x.at) as last_at,
                        sum(x.total) filter (where x.direction = 'out') as out_total,
                        sum(x.total) filter (where x.direction = 'in') as in_total
                 from ph.exchange_docs x group by 1) d on d.exchange_id = e.id
      where e.customer_id = c.id), '[]'::jsonb));
end $$;

revoke all on function ph.customer_exchange(jsonb), ph.customer_exchange_debt(bigint) from public, anon;
grant execute on function ph.customer_exchange(jsonb), ph.customer_exchange_debt(bigint) to authenticated;

insert into ph.menu_rpcs (path, keys) values
  ('rpc/customer_exchange', '{sales,returns,exchange}'), ('rpc/customer_exchange_debt', '{creditcards,hdcards,exchange}');

-- «يمكنه اجراء عمليات تبادل» على فتح عملية العميل كمان
create or replace function ph.menu_gate() returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_path   text := ltrim(coalesce(current_setting('request.path', true), ''), '/');
  v_method text := coalesce(current_setting('request.method', true), 'GET');
  v_keys   text[];
  v_menus  text[];
  v_role   text;
  v_perms  jsonb;
  v_perm   text;
begin
  if v_path = '' or (v_path not like 'rpc/%' and v_method in ('GET', 'HEAD')) then return; end if;
  select s.menus, s.role, s.perms into v_menus, v_role, v_perms from ph.staff s where s.user_id = auth.uid() and s.active;
  v_perm := case
    when v_path in ('items', 'item_barcodes', 'item_contents', 'rpc/item_contents_set', 'rpc/item_recipe_set',
                    'rpc/item_pic_add', 'rpc/item_pic_delete', 'rpc/item_pic_main',
                    'rpc/item_serial_add', 'rpc/item_serial_delete') then 'change_item'
    when v_path in ('rpc/save_exchange', 'rpc/delete_exchange', 'rpc/save_exchange_doc', 'rpc/finish_exchange',
                    'rpc/customer_exchange') then 'exchange'
    when v_path = 'rpc/account_moves_last' then 'show_money_moves'
    when v_path = 'rpc/report_money' then 'show_account_moves'
  end;
  if v_perm is not null and v_role is distinct from 'owner' and v_perms ->> v_perm = 'false' then
    raise exception '%', case v_perm
      when 'change_item' then 'صلاحياتك كمستخدم لا تمكنك من اجراء اى تعديلات على الاصناف'
      when 'exchange' then 'غير مسموح لك اجراء تبادل'
      else 'ليس لديك الصلاحية لاتمام العملية' end using errcode = '42501';
  end if;
  select m.keys into v_keys from ph.menu_rpcs m where m.path = v_path;
  if v_keys is null then return; end if;
  if v_menus is null or v_role in ('owner', 'manager') then return; end if;   -- المالك والمشرف بيدخلوا كل القوايم
  if not (v_keys && v_menus) then
    raise exception 'مش مسموح: الشاشة دي مش من القوايم بتاعتك' using errcode = '42501';
  end if;
end $$;
revoke all on function ph.menu_gate() from public, anon, authenticated;
