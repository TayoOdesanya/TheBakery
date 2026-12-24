-- All financial values ending in _pence are integer GBP minor units.
-- UTC timestamptz for instants; date/time columns describe Europe/London schedules.
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id),
  email text not null unique check (email = lower(trim(email))),
  name text not null default '',
  status text not null default 'provisioning' check (status in ('provisioning','approved','suspended')),
  created_at timestamptz not null default now()
);
create table public.staff (
  user_id uuid primary key references auth.users(id),
  role text not null default 'admin' check (role in ('admin','fulfilment')),
  active boolean not null default true
);
create table public.categories (
  id uuid primary key default gen_random_uuid(), name text not null unique, sort_order integer not null default 0
);
create table public.products (
  id uuid primary key default gen_random_uuid(), category_id uuid references public.categories(id),
  name text not null check (length(name) between 1 and 150), description text not null default '',
  price_pence integer not null check (price_pence > 0 and price_pence <= 1000000),
  image_path text not null default '/images/bread.svg',
  ingredients text not null default '', allergens text not null default '',
  dietary text[] not null default '{}', active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.daily_stock (
  product_id uuid not null references public.products(id), delivery_date date not null,
  quantity integer not null default 0 check (quantity >= 0),
  reserved integer not null default 0 check (reserved >= 0),
  sold integer not null default 0 check (sold >= 0),
  primary key (product_id, delivery_date), check (reserved + sold <= quantity)
);
create table public.delivery_rules (
  id boolean primary key default true check (id), enabled boolean not null default false,
  postcode_prefixes text[] not null default '{}',
  fee_pence integer not null default 350 check (fee_pence >= 0),
  minimum_pence integer not null default 1500 check (minimum_pence >= 0),
  delivery_days integer[] not null default '{2,4,6}',
  cutoff time not null default '16:00', lead_days integer not null default 1 check (lead_days between 0 and 30),
  reservation_minutes integer not null default 30 check (reservation_minutes between 5 and 120),
  instructions text not null default '',
  check (delivery_days <@ array[0,1,2,3,4,5,6])
);
insert into public.delivery_rules(id) values (true);
create table public.delivery_addresses (
  id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.customers(id),
  recipient text not null, line1 text not null, line2 text not null default '',
  city text not null, postcode text not null, phone text not null, created_at timestamptz not null default now()
);
create table public.orders (
  id uuid primary key default gen_random_uuid(), number bigint generated always as identity unique,
  customer_id uuid not null references public.customers(id),
  idempotency_key uuid not null, status text not null default 'pending_payment'
    check (status in ('pending_payment','paid','preparing','ready','out_for_delivery','delivered','expired','cancelled','payment_review')),
  subtotal_pence integer not null check (subtotal_pence >= 0),
  delivery_pence integer not null check (delivery_pence >= 0),
  total_pence integer not null check (total_pence = subtotal_pence + delivery_pence),
  delivery_date date not null, address_snapshot jsonb not null,
  reservation_expires_at timestamptz not null, reservation_state text not null default 'reserved'
    check (reservation_state in ('reserved','released','sold')),
  review_reason text, created_at timestamptz not null default now(),
  unique(customer_id,idempotency_key)
);
create table public.order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id),
  product_id uuid not null references public.products(id), product_name text not null,
  price_pence integer not null check (price_pence > 0), quantity integer not null check (quantity between 1 and 99),
  allergens_snapshot text not null default '', unique(order_id,product_id)
);
create table public.payment_attempts (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id),
  provider text not null, provider_reference text unique,
  status text not null default 'created' check (status in ('created','pending','confirmed','failed','expired','review','refunded')),
  amount_pence integer not null check (amount_pence > 0), currency text not null default 'GBP' check (currency = 'GBP'),
  expected_crypto numeric(36,18), crypto_currency text, network text,
  checkout_url text, expires_at timestamptz not null, created_at timestamptz not null default now()
);
create table public.payment_events (
  id uuid primary key default gen_random_uuid(), payment_id uuid not null references public.payment_attempts(id),
  provider_event_id text not null, status text not null, payload jsonb not null,
  created_at timestamptz not null default now(), unique(payment_id,provider_event_id)
);
create table public.order_status_history (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id),
  status text not null, note text not null default '', actor_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create table public.order_requests (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id),
  kind text not null check (kind in ('cancellation','refund')), reason text not null,
  status text not null default 'open' check (status in ('open','approved','rejected','resolved')),
  resolution text not null default '', created_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(), order_id uuid references public.orders(id),
  recipient text not null, subject text not null, body text not null, dedupe_key text not null unique,
  status text not null default 'pending' check (status in ('pending','sending','sent','failed')),
  attempts integer not null default 0, next_attempt_at timestamptz not null default now(),
  locked_until timestamptz, lock_token uuid, last_error text,
  created_at timestamptz not null default now()
);
create table public.audit_log (
  id uuid primary key default gen_random_uuid(), actor_id uuid references auth.users(id),
  action text not null, entity_id text, details jsonb not null default '{}', created_at timestamptz not null default now()
);
create table public.rate_limits (
  key text primary key, attempts integer not null default 1, expires_at timestamptz not null
);
create index orders_customer_date on public.orders(customer_id,created_at desc);
create index orders_expiry on public.orders(reservation_expires_at) where reservation_state = 'reserved';
create index payments_pending on public.payment_attempts(created_at) where status in ('created','pending');
create index notifications_due on public.notifications(next_attempt_at) where status in ('pending','sending');

create function public.is_staff(required_role text default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt()->>'aal') = 'aal2',false) and exists (
    select 1 from public.staff where user_id = auth.uid() and active and (required_role is null or role = required_role)
  );
$$;
create function public.current_customer_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.customers where auth_user_id = auth.uid() and status = 'approved';
$$;
create function public.consume_rate_limit(p_key text, p_limit integer, p_seconds integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_attempts integer;
begin
  insert into public.rate_limits(key,attempts,expires_at) values(p_key,1,now()+make_interval(secs=>p_seconds))
  on conflict(key) do update set
    attempts = case when public.rate_limits.expires_at <= now() then 1 else public.rate_limits.attempts+1 end,
    expires_at = case when public.rate_limits.expires_at <= now() then excluded.expires_at else public.rate_limits.expires_at end
  returning attempts into v_attempts;
  return v_attempts <= p_limit;
end;
$$;

create function public.create_order(p_items jsonb, p_address jsonb, p_date date, p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_customer uuid := public.current_customer_id(); v_order uuid; v_rules public.delivery_rules;
  v_item record; v_product public.products; v_stock public.daily_stock;
  v_subtotal integer := 0; v_qty integer; v_postcode text;
  v_local timestamp := now() at time zone 'Europe/London';
begin
  if v_customer is null then raise exception 'Approved customer account required'; end if;
  -- Serialize idempotent retries before taking inventory locks.
  perform pg_advisory_xact_lock(hashtextextended(v_customer::text||p_key::text,0));
  select id into v_order from public.orders where customer_id=v_customer and idempotency_key=p_key;
  if found then return v_order; end if;
  select * into v_rules from public.delivery_rules where id=true for share;
  if not v_rules.enabled then raise exception 'Delivery is not yet available'; end if;
  v_postcode := upper(regexp_replace(coalesce(p_address->>'postcode',''),'\s','','g'));
  if not v_postcode ~ '^[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}$' then raise exception 'Enter a valid UK postcode'; end if;
  if not exists(select 1 from unnest(v_rules.postcode_prefixes) prefix
    where left(v_postcode,length(v_postcode)-3) ~ ('^'||upper(replace(prefix,' ',''))||'[A-Z]?$')) then raise exception 'Postcode outside delivery area'; end if;
  if length(trim(coalesce(p_address->>'recipient',''))) < 2 or length(trim(coalesce(p_address->>'line1',''))) < 3
    or length(trim(coalesce(p_address->>'city',''))) < 2 or length(trim(coalesce(p_address->>'phone',''))) < 7
    then raise exception 'Complete the delivery address'; end if;
  if p_date < v_local::date + v_rules.lead_days or p_date > v_local::date+60
    or not extract(dow from p_date)::integer = any(v_rules.delivery_days)
    or (p_date = v_local::date + v_rules.lead_days and v_local::time >= v_rules.cutoff)
    then raise exception 'Delivery date unavailable or cutoff passed'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30
    then raise exception 'Select between 1 and 30 products'; end if;
  if (select count(distinct x->>'productId') from jsonb_array_elements(p_items) x) <> jsonb_array_length(p_items)
    then raise exception 'Duplicate products'; end if;
  -- Lock every stock row in consistent product order to avoid deadlocks.
  for v_item in select value from jsonb_array_elements(p_items) order by value->>'productId' loop
    v_qty := (v_item.value->>'quantity')::integer;
    if v_qty is null or v_qty not between 1 and 99 then raise exception 'Invalid quantity'; end if;
    select * into v_product from public.products where id=(v_item.value->>'productId')::uuid and active for share;
    if not found then raise exception 'Product unavailable'; end if;
    select * into v_stock from public.daily_stock where product_id=v_product.id and delivery_date=p_date for update;
    if not found or v_stock.quantity-v_stock.reserved-v_stock.sold < v_qty then raise exception 'Insufficient stock for %',v_product.name; end if;
    v_subtotal := v_subtotal + v_product.price_pence*v_qty;
  end loop;
  if v_subtotal < v_rules.minimum_pence then raise exception 'Minimum order value not met'; end if;
  insert into public.orders(customer_id,idempotency_key,subtotal_pence,delivery_pence,total_pence,delivery_date,address_snapshot,reservation_expires_at)
    values(v_customer,p_key,v_subtotal,v_rules.fee_pence,v_subtotal+v_rules.fee_pence,p_date,p_address,
      now()+make_interval(mins=>v_rules.reservation_minutes)) returning id into v_order;
  for v_item in select value from jsonb_array_elements(p_items) loop
    select * into v_product from public.products where id=(v_item.value->>'productId')::uuid;
    v_qty := (v_item.value->>'quantity')::integer;
    update public.daily_stock set reserved=reserved+v_qty where product_id=v_product.id and delivery_date=p_date;
    insert into public.order_items(order_id,product_id,product_name,price_pence,quantity,allergens_snapshot)
      values(v_order,v_product.id,v_product.name,v_product.price_pence,v_qty,v_product.allergens);
  end loop;
  insert into public.order_status_history(order_id,status,actor_id) values(v_order,'pending_payment',auth.uid());
  return v_order;
end;
$$;

create function public.release_order_stock(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders; v_item record;
begin
  select * into v_order from public.orders where id=p_order for update;
  if v_order.reservation_state <> 'reserved' then return; end if;
  for v_item in select * from public.order_items where order_id=p_order order by product_id loop
    update public.daily_stock set reserved=reserved-v_item.quantity
      where product_id=v_item.product_id and delivery_date=v_order.delivery_date;
  end loop;
  update public.orders set reservation_state='released' where id=p_order;
end;
$$;
create function public.expire_reservations() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_order record; v_count integer := 0;
begin
  for v_order in select id from public.orders where reservation_state='reserved' and reservation_expires_at<=now()
    order by id for update skip locked loop
    perform public.release_order_stock(v_order.id);
    update public.orders set status=case when status='pending_payment' then 'expired' else status end where id=v_order.id;
    insert into public.order_status_history(order_id,status,note) select id,status,'Reservation expired' from public.orders where id=v_order.id;
    v_count:=v_count+1;
  end loop;
  update public.payment_attempts set status='expired' where status in ('created','pending') and expires_at<=now();
  delete from public.rate_limits where expires_at < now()-interval '1 day';
  return v_count;
end;
$$;

create function public.apply_payment_event(p_payment uuid,p_reference text,p_event text,p_status text,
  p_pence integer,p_currency text,p_actual numeric,p_asset text,p_network text,p_payload jsonb default '{}') returns text
language plpgsql security definer set search_path = '' as $$
declare v_payment public.payment_attempts; v_order public.orders; v_item record; v_reason text;
begin
  -- Order lock first: expiry, fulfilment and competing successful attempts serialize here.
  select o.* into v_order from public.orders o join public.payment_attempts p on p.order_id=o.id where p.id=p_payment for update of o;
  if not found then raise exception 'Payment not found'; end if;
  select * into v_payment from public.payment_attempts where id=p_payment for update;
  if v_payment.provider_reference is distinct from p_reference then raise exception 'Payment reference mismatch'; end if;
  if p_pence is distinct from v_payment.amount_pence or p_currency is distinct from 'GBP'
    or p_asset is distinct from v_payment.crypto_currency or p_network is distinct from v_payment.network
    then raise exception 'Payment quote mismatch'; end if;
  if p_status not in ('pending','confirmed','failed','expired','refunded','partial') then raise exception 'Invalid payment status'; end if;
  insert into public.payment_events(payment_id,provider_event_id,status,payload)
    values(p_payment,p_event,p_status,p_payload) on conflict do nothing;
  if not found then return 'duplicate'; end if;
  -- A stale pending/failed event must never reverse a confirmed payment.
  if v_payment.status in ('confirmed','review','refunded') and p_status <> 'refunded' then return 'ignored'; end if;
  if p_status='refunded' then v_reason:='Refund notification requires reconciliation';
  elsif p_status='partial' or (p_status='confirmed' and (p_actual is null or v_payment.expected_crypto is null or p_actual<v_payment.expected_crypto)) then v_reason:='Underpayment';
  elsif p_status='confirmed' and p_actual>v_payment.expected_crypto then v_reason:='Overpayment';
  elsif p_status='confirmed' and (v_order.reservation_state<>'reserved' or v_order.reservation_expires_at<=now() or v_payment.expires_at<=now() or v_order.status<>'pending_payment')
    then v_reason:='Late payment or additional successful payment';
  end if;
  if v_reason is not null then
    update public.payment_attempts set status=case when p_status='refunded' then 'refunded' else 'review' end where id=p_payment;
    -- Never regress an order already in fulfilment when another attempt succeeds.
    update public.orders set review_reason=v_reason,status=case when status in ('pending_payment','expired','cancelled') then 'payment_review' else status end where id=v_order.id;
    insert into public.audit_log(action,entity_id,details) values('payment.exception',v_order.id::text,jsonb_build_object('reason',v_reason,'paymentId',p_payment));
    return 'review';
  end if;
  if p_status='confirmed' then
    for v_item in select * from public.order_items where order_id=v_order.id order by product_id loop
      update public.daily_stock set reserved=reserved-v_item.quantity,sold=sold+v_item.quantity
        where product_id=v_item.product_id and delivery_date=v_order.delivery_date;
    end loop;
    update public.payment_attempts set status='confirmed' where id=p_payment;
    update public.orders set status='paid',reservation_state='sold' where id=v_order.id;
    insert into public.order_status_history(order_id,status) values(v_order.id,'paid');
    insert into public.notifications(order_id,recipient,subject,body,dedupe_key)
      select v_order.id,c.email,'Your Bakery order is confirmed',
        'Payment received for order #'||v_order.number||'. Delivery date: '||v_order.delivery_date||'.',v_order.id||':paid'
      from public.customers c where c.id=v_order.customer_id on conflict do nothing;
    return 'paid';
  end if;
  update public.payment_attempts set status=p_status where id=p_payment;
  return p_status;
end;
$$;

create function public.transition_order(p_order uuid,p_status text,p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders; v_email text;
begin
  if not public.is_staff() then raise exception 'Staff MFA required'; end if;
  select * into v_order from public.orders where id=p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.review_reason is not null then raise exception 'Invalid order transition; payment exception requires review'; end if;
  if not ((v_order.status='paid' and p_status='preparing') or (v_order.status='preparing' and p_status='ready')
    or (v_order.status='ready' and p_status='out_for_delivery') or (v_order.status='out_for_delivery' and p_status='delivered')
    or (public.is_staff('admin') and v_order.status='pending_payment' and p_status='cancelled'))
    then raise exception 'Invalid order transition; paid orders require refund review before cancellation'; end if;
  if p_status='cancelled' then perform public.release_order_stock(p_order); end if;
  update public.orders set status=p_status where id=p_order;
  insert into public.order_status_history(order_id,status,note,actor_id) values(p_order,p_status,p_note,auth.uid());
  insert into public.audit_log(actor_id,action,entity_id,details) values(auth.uid(),'order.status',p_order::text,jsonb_build_object('status',p_status));
  select email into v_email from public.customers where id=v_order.customer_id;
  insert into public.notifications(order_id,recipient,subject,body,dedupe_key)
    values(p_order,v_email,'An update on your Bakery order','Order #'||v_order.number||': '||replace(p_status,'_',' '),p_order||':'||p_status)
    on conflict do nothing;
end;
$$;
create function public.claim_notifications(p_limit integer default 10) returns setof public.notifications
language plpgsql security definer set search_path = '' as $$
begin
  return query with due as (
    select id from public.notifications where (status='pending' and next_attempt_at<=now())
      or (status='sending' and locked_until<=now()) order by created_at for update skip locked limit least(p_limit,25)
  ) update public.notifications n set status='sending',locked_until=now()+interval '2 minutes',
    lock_token=gen_random_uuid(),attempts=attempts+1 from due where n.id=due.id returning n.*;
end;
$$;

-- RLS is the second boundary, including for clients calling Supabase directly.
do $$ declare t text; begin
  foreach t in array array['customers','staff','categories','products','daily_stock','delivery_rules','delivery_addresses','orders',
    'order_items','payment_attempts','payment_events','order_status_history','order_requests','notifications','audit_log','rate_limits'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('grant all on public.%I to service_role',t);
  end loop;
end $$;
grant usage on schema public to anon,authenticated,service_role;
grant usage,select on all sequences in schema public to service_role;
grant select on public.products,public.categories to anon,authenticated;
create policy products_public on public.products for select using (active or public.is_staff());
create policy categories_public on public.categories for select using (true);
grant select on public.customers,public.staff,public.orders,public.order_items,public.payment_attempts,public.order_status_history,public.order_requests to authenticated;
create policy customer_self on public.customers for select to authenticated using (auth_user_id=auth.uid() or public.is_staff());
create policy staff_self on public.staff for select to authenticated using (user_id=auth.uid());
create policy orders_owner on public.orders for select to authenticated using (customer_id=public.current_customer_id() or public.is_staff());
create policy items_owner on public.order_items for select to authenticated using (exists(select 1 from public.orders where id=order_id));
create policy payments_owner on public.payment_attempts for select to authenticated using (exists(select 1 from public.orders where id=order_id));
create policy history_owner on public.order_status_history for select to authenticated using (exists(select 1 from public.orders where id=order_id));
create policy requests_owner on public.order_requests for select to authenticated using (exists(select 1 from public.orders where id=order_id));
-- Functions are private by default; explicitly expose only guarded operations.
revoke execute on all functions in schema public from public,anon,authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.is_staff(text),public.current_customer_id() to anon,authenticated;
grant execute on function public.create_order(jsonb,jsonb,date,uuid),public.transition_order(uuid,text,text) to authenticated;
