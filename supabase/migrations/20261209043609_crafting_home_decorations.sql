-- Craft a first home decoration and persist it in a citizen-owned house.
create table public.craft_recipes (
  output_item_id uuid primary key references public.item_catalog(id),
  output_quantity integer not null default 1 check (output_quantity between 1 and 99),
  active boolean not null default true
);

create table public.craft_recipe_ingredients (
  output_item_id uuid not null references public.craft_recipes(output_item_id) on delete cascade,
  item_id uuid not null references public.item_catalog(id),
  quantity integer not null check (quantity between 1 and 99),
  primary key (output_item_id,item_id)
);

create table public.home_decorations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  plot_id uuid not null references public.plots(id) on delete cascade,
  item_id uuid not null references public.item_catalog(id),
  slot integer not null check (slot between 1 and 6),
  created_at timestamptz not null default now(),
  unique (plot_id,slot)
);

insert into public.craft_recipes(output_item_id,output_quantity)
select id,1 from public.item_catalog where slug='lamp-taman'
on conflict(output_item_id) do update set output_quantity=excluded.output_quantity,active=true;

insert into public.craft_recipe_ingredients(output_item_id,item_id,quantity)
select output.id,ingredient.id,needs.quantity
from public.item_catalog output
cross join (values ('kayu-pinus',3),('batu-sungai',2)) as needs(slug,quantity)
join public.item_catalog ingredient on ingredient.slug=needs.slug
where output.slug='lamp-taman'
on conflict(output_item_id,item_id) do update set quantity=excluded.quantity;

alter table public.craft_recipes enable row level security;
alter table public.craft_recipe_ingredients enable row level security;
alter table public.home_decorations enable row level security;
create policy craft_recipes_read on public.craft_recipes for select to authenticated using(active);
create policy craft_recipe_ingredients_read on public.craft_recipe_ingredients for select to authenticated
  using(exists(select 1 from public.craft_recipes r where r.output_item_id=craft_recipe_ingredients.output_item_id and r.active));
create policy home_decorations_read_own on public.home_decorations for select to authenticated using(owner_id=auth.uid());
grant select on public.craft_recipes,public.craft_recipe_ingredients,public.home_decorations to authenticated;

create or replace function public.craft_inventory_item(p_output_item uuid) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_recipe public.craft_recipes; v_need record; v_stock integer; v_output integer; v_name text;
begin
  if v_user is null then raise exception 'Masuk terlebih dahulu untuk membuat barang.'; end if;
  select * into v_recipe from public.craft_recipes where output_item_id=p_output_item and active for share;
  if not found then raise exception 'Resep ini belum tersedia.'; end if;
  if not exists(select 1 from public.craft_recipe_ingredients where output_item_id=p_output_item) then raise exception 'Resep belum memiliki bahan.'; end if;
  for v_need in select item_id,quantity from public.craft_recipe_ingredients where output_item_id=p_output_item order by item_id loop
    select quantity into v_stock from public.inventory where owner_id=v_user and item_id=v_need.item_id for update;
    if v_stock is null or v_stock<v_need.quantity then
      select name into v_name from public.item_catalog where id=v_need.item_id;
      raise exception 'Bahan % belum cukup.',v_name;
    end if;
  end loop;
  for v_need in select item_id,quantity from public.craft_recipe_ingredients where output_item_id=p_output_item order by item_id loop
    update public.inventory set quantity=quantity-v_need.quantity,updated_at=now() where owner_id=v_user and item_id=v_need.item_id;
    insert into public.item_ledger(owner_id,item_id,quantity,reason) values(v_user,v_need.item_id,-v_need.quantity,'crafted:'||p_output_item::text);
  end loop;
  insert into public.inventory(owner_id,item_id,quantity) values(v_user,p_output_item,v_recipe.output_quantity)
  on conflict(owner_id,item_id) do update set quantity=public.inventory.quantity+excluded.quantity,updated_at=now()
  returning quantity into v_output;
  if v_output>999 then raise exception 'Tas penuh untuk barang ini.'; end if;
  select name into v_name from public.item_catalog where id=p_output_item;
  insert into public.item_ledger(owner_id,item_id,quantity,reason) values(v_user,p_output_item,v_recipe.output_quantity,'crafted');
  insert into public.activities(owner_id,kind,message) values(v_user,'craft','Membuat '||v_name||' dari bahan alam');
  return jsonb_build_object('name',v_name,'quantity',v_recipe.output_quantity);
end; $$;

create or replace function public.place_home_decoration(p_plot uuid,p_item uuid,p_slot integer) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_item_name text; v_quantity integer; v_decoration uuid;
begin
  if v_user is null then raise exception 'Masuk terlebih dahulu.'; end if;
  if p_slot is null or p_slot<1 or p_slot>6 then raise exception 'Pilih slot dekorasi 1 sampai 6.'; end if;
  if not exists(select 1 from public.buildings where plot_id=p_plot and owner_id=v_user) then raise exception 'Kamu hanya bisa menghias rumah milikmu.'; end if;
  select name into v_item_name from public.item_catalog where id=p_item and category='decor' and active;
  if not found then raise exception 'Barang ini bukan dekorasi yang dapat dipasang.'; end if;
  if exists(select 1 from public.home_decorations where plot_id=p_plot and slot=p_slot) then raise exception 'Slot rumah ini sudah terisi.'; end if;
  select quantity into v_quantity from public.inventory where owner_id=v_user and item_id=p_item for update;
  if v_quantity is null or v_quantity<1 then raise exception 'Dekorasi tidak ada di tasmu.'; end if;
  update public.inventory set quantity=quantity-1,updated_at=now() where owner_id=v_user and item_id=p_item;
  insert into public.home_decorations(owner_id,plot_id,item_id,slot) values(v_user,p_plot,p_item,p_slot) returning id into v_decoration;
  insert into public.item_ledger(owner_id,item_id,quantity,reason) values(v_user,p_item,-1,'home_place:'||p_plot::text);
  insert into public.activities(owner_id,kind,message) values(v_user,'home','Memasang '||v_item_name||' di rumah');
  return v_decoration;
end; $$;

create or replace function public.store_home_decoration(p_decoration uuid) returns text
language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_item uuid; v_name text; v_quantity integer;
begin
  if v_user is null then raise exception 'Masuk terlebih dahulu.'; end if;
  select d.item_id,c.name into v_item,v_name from public.home_decorations d join public.item_catalog c on c.id=d.item_id
  where d.id=p_decoration and d.owner_id=v_user for update of d;
  if not found then raise exception 'Dekorasi tidak ditemukan di rumahmu.'; end if;
  delete from public.home_decorations where id=p_decoration and owner_id=v_user;
  insert into public.inventory(owner_id,item_id,quantity) values(v_user,v_item,1)
  on conflict(owner_id,item_id) do update set quantity=public.inventory.quantity+1,updated_at=now()
  returning quantity into v_quantity;
  if v_quantity>999 then raise exception 'Tas penuh untuk barang ini.'; end if;
  insert into public.item_ledger(owner_id,item_id,quantity,reason) values(v_user,v_item,1,'home_store');
  insert into public.activities(owner_id,kind,message) values(v_user,'home','Menyimpan '||v_name||' kembali ke tas');
  return v_name;
end; $$;

revoke all on function public.craft_inventory_item(uuid) from public,anon;
revoke all on function public.place_home_decoration(uuid,uuid,integer) from public,anon;
revoke all on function public.store_home_decoration(uuid) from public,anon;
grant execute on function public.craft_inventory_item(uuid),public.place_home_decoration(uuid,uuid,integer),public.store_home_decoration(uuid) to authenticated;
