insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('products','products',true,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
create policy product_images_read on storage.objects for select using (bucket_id='products');
create policy product_images_admin_insert on storage.objects for insert to authenticated
with check (bucket_id='products' and public.is_staff('admin'));
create policy product_images_admin_update on storage.objects for update to authenticated
using (bucket_id='products' and public.is_staff('admin')) with check (bucket_id='products' and public.is_staff('admin'));
create policy product_images_admin_delete on storage.objects for delete to authenticated
using (bucket_id='products' and public.is_staff('admin'));
