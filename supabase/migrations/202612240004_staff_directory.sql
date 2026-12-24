-- Only server credentials can resolve staff sign-in addresses.
create function public.is_staff_email(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from auth.users u join public.staff s on s.user_id=u.id where s.active and lower(u.email)=p_email);
$$;
revoke execute on function public.is_staff_email(text) from public,anon,authenticated;
grant execute on function public.is_staff_email(text) to service_role;
