insert into public.categories(id,name,sort_order) values
('10000000-0000-4000-8000-000000000001','Bread',1),
('10000000-0000-4000-8000-000000000002','Pastries',2),
('10000000-0000-4000-8000-000000000003','Sweet things',3);
insert into public.products(id,category_id,name,description,price_pence,image_path,ingredients,allergens,dietary) values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','The everyday sourdough','A slow-fermented loaf with a crisp, golden crust and a wonderfully soft centre.',650,'/images/bread.svg','Wheat flour, water, sea salt, sourdough starter','Wheat (gluten)',array['Vegan']),
('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Butter croissant','Layers of cultured butter, folded by hand and baked until beautifully flaky.',320,'/images/croissant.svg','Wheat flour, butter, milk, yeast, sugar, egg, salt','Wheat (gluten), milk, egg',array['Vegetarian']),
('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003','Cinnamon morning bun','Soft dough, a generous swirl of cinnamon and a little vanilla glaze.',380,'/images/bun.svg','Wheat flour, butter, milk, sugar, cinnamon, egg, yeast','Wheat (gluten), milk, egg',array['Vegetarian']),
('20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','Rosemary focaccia','Olive oil, rosemary and sea salt. Made for sharing, dipping and second helpings.',550,'/images/focaccia.svg','Wheat flour, water, olive oil, rosemary, yeast, sea salt','Wheat (gluten)',array['Vegan']);
-- Local demonstration rules only. Real delivery areas must be agreed before deployment.
update public.delivery_rules set enabled=true,postcode_prefixes=array['SW1','SE1','E1'],delivery_days=array[0,1,2,3,4,5,6],instructions='Local test delivery area. Production rules are not yet agreed.';
insert into public.daily_stock(product_id,delivery_date,quantity)
select p.id,((now() at time zone 'Europe/London')::date+d),20 from public.products p cross join generate_series(1,30) d;
