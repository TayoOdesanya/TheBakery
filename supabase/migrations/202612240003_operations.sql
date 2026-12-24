create function public.begin_simulated_payment(p_order uuid,p_customer uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders; v_id uuid;
begin
  select o.* into v_order from public.orders o join public.customers c on c.id=o.customer_id
    where o.id=p_order and c.id=p_customer and c.status='approved' for update of o;
  if not found then raise exception 'Order not found'; end if;
  if v_order.status<>'pending_payment' or v_order.reservation_state<>'reserved' or v_order.reservation_expires_at<=now()
    then raise exception 'Reservation expired or order no longer payable'; end if;
  select id into v_id from public.payment_attempts where order_id=p_order and status in ('created','pending') and expires_at>now() order by created_at desc limit 1;
  if found then return v_id; end if;
  if (select count(*) from public.payment_attempts where order_id=p_order)>=10 then raise exception 'Payment attempt limit reached'; end if;
  v_id:=gen_random_uuid();
  insert into public.payment_attempts(id,order_id,provider,provider_reference,status,amount_pence,expected_crypto,crypto_currency,network,expires_at,checkout_url)
    values(v_id,p_order,'simulated','sim_'||v_id,'pending',v_order.total_pence,v_order.total_pence::numeric/100,'TEST','simulation',v_order.reservation_expires_at,'/pay/'||v_id);
  return v_id;
end;
$$;
create function public.admin_write(p_action text,p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_stock public.daily_stock;
begin
  if not public.is_staff('admin') then raise exception 'Administrator MFA required'; end if;
  v_id:=nullif(p_data->>'id','')::uuid;
  if p_action='product' then
    insert into public.products(id,category_id,name,description,price_pence,image_path,ingredients,allergens,dietary,active)
    values(coalesce(v_id,gen_random_uuid()),(p_data->>'category_id')::uuid,p_data->>'name',p_data->>'description',
      (p_data->>'price_pence')::integer,p_data->>'image_path',p_data->>'ingredients',p_data->>'allergens',
      array(select jsonb_array_elements_text(p_data->'dietary')),(p_data->>'active')::boolean)
    on conflict(id) do update set category_id=excluded.category_id,name=excluded.name,description=excluded.description,
      price_pence=excluded.price_pence,image_path=excluded.image_path,ingredients=excluded.ingredients,
      allergens=excluded.allergens,dietary=excluded.dietary,active=excluded.active;
  elsif p_action='category' then
    insert into public.categories(id,name) values(coalesce(v_id,gen_random_uuid()),p_data->>'name')
    on conflict(id) do update set name=excluded.name;
  elsif p_action='stock' then
    insert into public.daily_stock(product_id,delivery_date,quantity)
      values((p_data->>'product_id')::uuid,(p_data->>'delivery_date')::date,(p_data->>'quantity')::integer)
    on conflict(product_id,delivery_date) do update set quantity=excluded.quantity;
  elsif p_action='customer_status' then
    if p_data->>'status' not in ('approved','suspended') then raise exception 'Invalid customer status'; end if;
    update public.customers set status=p_data->>'status' where id=v_id and auth_user_id is not null;
    if not found then raise exception 'Customer provisioning incomplete'; end if;
  elsif p_action='delivery' then
    update public.delivery_rules set enabled=(p_data->>'enabled')::boolean,
      postcode_prefixes=array(select jsonb_array_elements_text(p_data->'postcode_prefixes')),
      fee_pence=(p_data->>'fee_pence')::integer,minimum_pence=(p_data->>'minimum_pence')::integer,
      delivery_days=array(select jsonb_array_elements_text(p_data->'delivery_days'))::integer[],
      cutoff=(p_data->>'cutoff')::time,lead_days=(p_data->>'lead_days')::integer,
      reservation_minutes=(p_data->>'reservation_minutes')::integer,instructions=p_data->>'instructions' where id=true;
  elsif p_action='request' then
    if p_data->>'status' not in ('approved','rejected','resolved') then raise exception 'Invalid request resolution'; end if;
    update public.order_requests set status=p_data->>'status',resolution=p_data->>'resolution' where id=v_id;
  elsif p_action='retry_notification' then
    update public.notifications set status='pending',next_attempt_at=now(),attempts=0,last_error=null
      where id=v_id and status='failed';
  else raise exception 'Unknown administrative action';
  end if;
  insert into public.audit_log(actor_id,action,entity_id,details)
    values(auth.uid(),'admin.'||p_action,coalesce(v_id::text,p_data->>'product_id'),p_data);
end;
$$;
create function public.request_order_review(p_order uuid,p_kind text,p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders; v_id uuid;
begin
  if public.current_customer_id() is null then raise exception 'Approved customer account required'; end if;
  select * into v_order from public.orders where id=p_order and customer_id=public.current_customer_id() for update;
  if not found then raise exception 'Order not found'; end if;
  if p_kind not in ('cancellation','refund') or length(trim(p_reason)) not between 5 and 1000 then raise exception 'Invalid request'; end if;
  select id into v_id from public.order_requests where order_id=p_order and kind=p_kind and status='open';
  if found then return v_id; end if;
  insert into public.order_requests(order_id,kind,reason) values(p_order,p_kind,p_reason) returning id into v_id;
  insert into public.audit_log(actor_id,action,entity_id) values(auth.uid(),'customer.'||p_kind,p_order::text);
  return v_id;
end;
$$;
revoke execute on function public.begin_simulated_payment(uuid,uuid),public.admin_write(text,jsonb),public.request_order_review(uuid,text,text) from public,anon,authenticated;
grant execute on function public.begin_simulated_payment(uuid,uuid) to service_role;
grant execute on function public.admin_write(text,jsonb),public.request_order_review(uuid,text,text) to authenticated;
