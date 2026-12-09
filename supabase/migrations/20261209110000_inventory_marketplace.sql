-- Authoritative starter inventory and NPC marketplace economy.
create table public.item_catalog (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null,
  category text not null check (category in ('consumable','seed','material','decor')),
  buy_price integer not null check (buy_price >= 0),
  sell_price integer not null check (sell_price >= 0 and sell_price <= buy_price),
  icon text not null default '📦',
  usable boolean not null default false,
  energy_effect integer not null default 0,
  hunger_effect integer not null default 0,
  health_effect integer not null default 0,
  active boolean not null default true
);

create table public.inventory (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  item_id uuid not null references public.item_catalog(id),
  quantity integer not null check (quantity between 0 and 999),
  updated_at timestamptz not null default now(),
  primary key (owner_id,item_id)
);

create table public.player_vitals (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  energy integer not null default 100 check (energy between 0 and 100),
  hunger integer not null default 100 check (hunger between 0 and 100),
  health integer not null default 100 check (health between 0 and 100),
  updated_at timestamptz not null default now()
);

create table public.item_ledger (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  item_id uuid not null references public.item_catalog(id),
  quantity integer not null check (quantity <> 0),
  reason text not null,
  created_at timestamptz not null default now()
);

insert into public.item_catalog(slug,name,description,category,buy_price,sell_price,icon,usable,energy_effect,hunger_effect,health_effect) values
 ('roti-kampung','Roti Kampung','Roti hangat untuk memulihkan tenaga dan mengisi perut.','consumable',18,9,'🍞',true,24,28,0),
 ('air-mineral','Air Mineral','Air minum untuk menyegarkan tubuh.','consumable',12,6,'🧃',true,8,0,5),
 ('benih-cabai','Benih Cabai','Benih untuk memulai kebun kecil di lahanmu.','seed',10,4,'🌶️',false,0,0,0),
 ('kayu-pinus','Kayu Pinus','Bahan alami untuk membuat perabot dan bangunan.','material',14,6,'🪵',false,0,0,0),
 ('batu-sungai','Batu Sungai','Bahan kuat yang dikumpulkan dari tepian sungai.','material',11,5,'🪨',false,0,0,0),
 ('lampu-taman','Lampu Taman','Dekorasi hangat untuk mempercantik halaman rumah.','decor',75,30,'🏮',false,0,0,0)
on conflict(slug) do update set name=excluded.name,description=excluded.description,category=excluded.category,buy_price=excluded.buy_price,sell_price=excluded.sell_price,icon=excluded.icon,usable=excluded.usable,energy_effect=excluded.energy_effect,hunger_effect=excluded.hunger_effect,health_effect=excluded.health_effect,active=true;

alter table public.item_catalog enable row level security;
alter table public.inventory enable row level security;
alter table public.player_vitals enable row level security;
alter table public.item_ledger enable row level security;
create policy item_catalog_read on public.item_catalog for select to anon,authenticated using(active);
create policy inventory_read_own on public.inventory for select to authenticated using(owner_id=auth.uid());
create policy vitals_read_own on public.player_vitals for select to authenticated using(owner_id=auth.uid());
create policy item_ledger_read_own on public.item_ledger for select to authenticated using(owner_id=auth.uid());
grant select on public.item_catalog to anon,authenticated;
grant select on public.inventory,public.player_vitals,public.item_ledger to authenticated;

insert into public.player_vitals(owner_id) select id from public.profiles on conflict(owner_id) do nothing;
-- Welcome bundle: a little food, water, and seed for every existing citizen.
insert into public.inventory(owner_id,item_id,quantity)
select p.id,i.id,stock.quantity
from public.profiles p
cross join (values ('roti-kampung',3),('air-mineral',2),('benih-cabai',2)) as stock(slug,quantity)
join public.item_catalog i on i.slug=stock.slug
on conflict(owner_id,item_id) do nothing;
insert into public.item_ledger(owner_id,item_id,quantity,reason)
select inv.owner_id,inv.item_id,inv.quantity,'welcome_bundle'
from public.inventory inv
join public.item_catalog i on i.id=inv.item_id and i.slug in ('roti-kampung','air-mineral','benih-cabai')
where not exists (select 1 from public.item_ledger l where l.owner_id=inv.owner_id and l.item_id=inv.item_id and l.reason='welcome_bundle');

create or replace function public.initialize_citizen_inventory() returns trigger
language plpgsql security definer set search_path=''
as $$
begin
  insert into public.player_vitals(owner_id) values(new.id) on conflict(owner_id) do nothing;
  insert into public.inventory(owner_id,item_id,quantity)
  select new.id,i.id,stock.quantity
  from (values ('roti-kampung',3),('air-mineral',2),('benih-cabai',2)) as stock(slug,quantity)
  join public.item_catalog i on i.slug=stock.slug
  on conflict(owner_id,item_id) do nothing;
  insert into public.item_ledger(owner_id,item_id,quantity,reason)
  select new.id,i.id,stock.quantity,'welcome_bundle'
  from (values ('roti-kampung',3),('air-mineral',2),('benih-cabai',2)) as stock(slug,quantity)
  join public.item_catalog i on i.slug=stock.slug;
  return new;
end; $$;
revoke all on function public.initialize_citizen_inventory() from public,anon,authenticated;
create trigger profile_inventory_init after insert on public.profiles for each row execute function public.initialize_citizen_inventory();

create or replace function public.buy_market_item(p_item uuid,p_quantity integer default 1) returns integer
language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_price integer; v_stock integer; v_total bigint;
begin
  if v_user is null then raise exception 'Masuk terlebih dahulu untuk berbelanja.'; end if;
  if p_quantity is null or p_quantity<1 or p_quantity>20 then raise exception 'Jumlah pembelian harus 1 sampai 20.'; end if;
  select buy_price into v_price from public.item_catalog where id=p_item and active for share;
  if v_price is null then raise exception 'Barang tidak tersedia.'; end if;
  v_total:=v_price::bigint*p_quantity;
  perform 1 from public.wallets where owner_id=v_user and currency='WGC' for update;
  update public.wallets set balance=balance-v_total where owner_id=v_user and currency='WGC' and balance>=v_total;
  if not found then raise exception 'WGC tidak cukup untuk membeli barang ini.'; end if;
  insert into public.wallet_ledger(owner_id,currency,amount,reason) values(v_user,'WGC',-v_total,'market_buy:'||p_item::text);
  insert into public.inventory(owner_id,item_id,quantity) values(v_user,p_item,p_quantity)
  on conflict(owner_id,item_id) do update set quantity=public.inventory.quantity+excluded.quantity,updated_at=now()
  returning quantity into v_stock;
  if v_stock>999 then raise exception 'Tas penuh untuk barang ini.'; end if;
  insert into public.item_ledger(owner_id,item_id,quantity,reason) values(v_user,p_item,p_quantity,'market_buy');
  insert into public.activities(owner_id,kind,message) select v_user,'market','Membeli '||p_quantity||' × '||name from public.item_catalog where id=p_item;
  return v_stock;
end; $$;

create or replace function public.sell_market_item(p_item uuid,p_quantity integer default 1) returns bigint
language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_price integer; v_stock integer; v_total bigint;
begin
  if v_user is null then raise exception 'Masuk terlebih dahulu untuk menjual barang.'; end if;
  if p_quantity is null or p_quantity<1 or p_quantity>99 then raise exception 'Jumlah penjualan harus 1 sampai 99.'; end if;
  select sell_price into v_price from public.item_catalog where id=p_item and active for share;
  if v_price is null then raise exception 'Barang tidak dapat dijual.'; end if;
  select quantity into v_stock from public.inventory where owner_id=v_user and item_id=p_item for update;
  if v_stock is null or v_stock<p_quantity then raise exception 'Jumlah barang di tas tidak cukup.'; end if;
  update public.inventory set quantity=quantity-p_quantity,updated_at=now() where owner_id=v_user and item_id=p_item;
  v_total:=v_price::bigint*p_quantity;
  update public.wallets set balance=balance+v_total where owner_id=v_user and currency='WGC';
  if not found then raise exception 'Dompet WGC tidak ditemukan.'; end if;
  insert into public.wallet_ledger(owner_id,currency,amount,reason) values(v_user,'WGC',v_total,'market_sell:'||p_item::text);
  insert into public.item_ledger(owner_id,item_id,quantity,reason) values(v_user,p_item,-p_quantity,'market_sell');
  insert into public.activities(owner_id,kind,message) select v_user,'market','Menjual '||p_quantity||' × '||name||' dan menerima '||v_total||' WGC' from public.item_catalog where id=p_item;
  return v_total;
end; $$;

create or replace function public.use_inventory_item(p_item uuid) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_item public.item_catalog; v_stock integer; v_energy integer; v_hunger integer; v_health integer;
begin
  if v_user is null then raise exception 'Masuk terlebih dahulu.'; end if;
  select * into v_item from public.item_catalog where id=p_item and active and usable for share;
  if v_item.id is null then raise exception 'Barang ini tidak dapat digunakan.'; end if;
  select quantity into v_stock from public.inventory where owner_id=v_user and item_id=p_item for update;
  if v_stock is null or v_stock<1 then raise exception 'Barang tidak ada di tasmu.'; end if;
  update public.inventory set quantity=quantity-1,updated_at=now() where owner_id=v_user and item_id=p_item;
  insert into public.player_vitals(owner_id) values(v_user) on conflict(owner_id) do nothing;
  update public.player_vitals set energy=greatest(0,least(100,energy+v_item.energy_effect)),hunger=greatest(0,least(100,hunger+v_item.hunger_effect)),health=greatest(0,least(100,health+v_item.health_effect)),updated_at=now()
  where owner_id=v_user returning energy,hunger,health into v_energy,v_hunger,v_health;
  insert into public.item_ledger(owner_id,item_id,quantity,reason) values(v_user,p_item,-1,'item_used');
  insert into public.activities(owner_id,kind,message) values(v_user,'item','Menggunakan '||v_item.name);
  return jsonb_build_object('name',v_item.name,'energy',v_energy,'hunger',v_hunger,'health',v_health);
end; $$;

create or replace function public.gather_world_material(p_slug text) returns integer
language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_item uuid; v_name text; v_stock integer;
begin
  if v_user is null then raise exception 'Masuk terlebih dahulu untuk mengumpulkan bahan.'; end if;
  if p_slug not in ('kayu-pinus','batu-sungai') then raise exception 'Bahan ini tidak bisa dikumpulkan di sini.'; end if;
  perform 1 from public.profiles where id=v_user for update;
  select id,name into v_item,v_name from public.item_catalog where slug=p_slug and category='material' and active;
  if v_item is null then raise exception 'Sumber bahan belum tersedia.'; end if;
  if exists(select 1 from public.item_ledger where owner_id=v_user and item_id=v_item and reason='world_gather' and created_at>now()-interval '90 seconds') then
    raise exception 'Tempat bahan sedang pulih. Coba kumpulkan lagi sebentar.';
  end if;
  insert into public.inventory(owner_id,item_id,quantity) values(v_user,v_item,1)
  on conflict(owner_id,item_id) do update set quantity=public.inventory.quantity+1,updated_at=now()
  returning quantity into v_stock;
  if v_stock>999 then raise exception 'Tas penuh untuk bahan ini.'; end if;
  insert into public.item_ledger(owner_id,item_id,quantity,reason) values(v_user,v_item,1,'world_gather');
  insert into public.player_vitals(owner_id) values(v_user) on conflict(owner_id) do nothing;
  update public.player_vitals set energy=greatest(0,energy-case when p_slug='kayu-pinus' then 6 else 8 end),hunger=greatest(0,hunger-8),updated_at=now() where owner_id=v_user;
  insert into public.activities(owner_id,kind,message) values(v_user,'gather','Mengumpulkan '||v_name||' dari alam Kota Kembang');
  return v_stock;
end; $$;

revoke all on function public.buy_market_item(uuid,integer) from public,anon;
revoke all on function public.sell_market_item(uuid,integer) from public,anon;
revoke all on function public.use_inventory_item(uuid) from public,anon;
revoke all on function public.gather_world_material(text) from public,anon;
grant execute on function public.buy_market_item(uuid,integer),public.sell_market_item(uuid,integer),public.use_inventory_item(uuid) to authenticated;
grant execute on function public.gather_world_material(text) to authenticated;
