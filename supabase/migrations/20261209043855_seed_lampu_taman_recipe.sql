-- Seed the Lampu Taman recipe using the canonical item_catalog slug.
insert into public.craft_recipes(output_item_id,output_quantity)
select id,1 from public.item_catalog where slug='lampu-taman'
on conflict(output_item_id) do update set output_quantity=excluded.output_quantity,active=true;

insert into public.craft_recipe_ingredients(output_item_id,item_id,quantity)
select output.id,ingredient.id,needs.quantity
from public.item_catalog output
cross join (values ('kayu-pinus',3),('batu-sungai',2)) as needs(slug,quantity)
join public.item_catalog ingredient on ingredient.slug=needs.slug
where output.slug='lampu-taman'
on conflict(output_item_id,item_id) do update set quantity=excluded.quantity;
