-- Player-to-player marketplace with escrowed inventory and atomic WGC settlement.
create table public.player_market_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  item_id uuid not null references public.item_catalog(id),
  quantity integer not null check (quantity between 1 and 99),
  unit_price bigint not null check (unit_price between 1 and 1000000),
  status text not null default 'active' check (status in ('active','sold','cancelled')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

create index player_market_active_created_idx on public.player_market_listings(created_at desc) where status='active';
create index player_market_seller_active_idx on public.player_market_listings(seller_id,created_at desc) where status='active';
alter table public.player_market_listings enable row level security;
create policy player_market_read on public.player_market_listings for select to authenticated using(status='active' or seller_id=auth.uid());
grant select on public.player_market_listings to authenticated;

create or replace function public.create_player_market_listing(p_item uuid,p_quantity integer,p_unit_price bigint)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_stock integer; v_listing uuid;
begin
  if v_user is null then raise exception 'Masuk terlebih dahulu untuk memasang barang.'; end if;
  if p_quantity is null or p_quantity<1 or p_quantity>99 then raise exception 'Jumlah barang harus 1 sampai 99.'; end if;
  if p_unit_price is null or p_unit_price<1 or p_unit_price>1000000 then raise exception 'Harga harus 1 sampai 1.000.000 WGC per barang.'; end if;
  perform 1 from public.item_catalog where id=p_item and active for share;
  if not found then raise exception 'Barang tidak tersedia untuk diperdagangkan.'; end if;
  select quantity into v_stock from public.inventory where owner_id=v_user and item_id=p_item for update;
  if v_stock is null or v_stock<p_quantity then raise exception 'Jumlah barang di tas tidak cukup.'; end if;
  update public.inventory set quantity=quantity-p_quantity,updated_at=now() where owner_id=v_user and item_id=p_item;
  insert into public.player_market_listings(seller_id,item_id,quantity,unit_price) values(v_user,p_item,p_quantity,p_unit_price) returning id into v_listing;
  insert into public.item_ledger(owner_id,item_id,quantity,reason) values(v_user,p_item,-p_quantity,'player_market_list');
  insert into public.activities(owner_id,kind,message) select v_user,'market','Memasang '||p_quantity||' × '||name||' di lapak warga' from public.item_catalog where id=p_item;
  return v_listing;
end; $$;

create or replace function public.buy_player_market_listing(p_listing uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_buyer uuid:=auth.uid(); v_seller uuid; v_item uuid; v_quantity integer; v_unit_price bigint; v_total bigint; v_stock integer; v_name text;
begin
  if v_buyer is null then raise exception 'Masuk terlebih dahulu untuk berdagang.'; end if;
  select seller_id,item_id,quantity,unit_price into v_seller,v_item,v_quantity,v_unit_price
    from public.player_market_listings where id=p_listing and status='active' for update;
  if v_seller is null then raise exception 'Lapak sudah ditutup atau barang sudah terjual.'; end if;
  if v_buyer=v_seller then raise exception 'Kamu tidak dapat membeli barang dari lapakmu sendiri.'; end if;
  v_total:=v_quantity::bigint*v_unit_price;
  perform owner_id from public.wallets where currency='WGC' and owner_id in (v_buyer,v_seller) order by owner_id for update;
  update public.wallets set balance=balance-v_total where owner_id=v_buyer and currency='WGC' and balance>=v_total;
  if not found then raise exception 'WGC tidak cukup untuk membeli lapak ini.'; end if;
  update public.wallets set balance=balance+v_total where owner_id=v_seller and currency='WGC';
  if not found then raise exception 'Dompet penjual tidak ditemukan.'; end if;
  insert into public.wallet_ledger(owner_id,currency,amount,reason) values(v_buyer,'WGC',-v_total,'player_market_buy:'||p_listing::text),(v_seller,'WGC',v_total,'player_market_sale:'||p_listing::text);
  insert into public.inventory(owner_id,item_id,quantity) values(v_buyer,v_item,v_quantity)
    on conflict(owner_id,item_id) do update set quantity=public.inventory.quantity+excluded.quantity,updated_at=now() returning quantity into v_stock;
  if v_stock>999 then raise exception 'Tas penuh untuk barang ini.'; end if;
  update public.player_market_listings set status='sold',closed_at=now() where id=p_listing;
  insert into public.item_ledger(owner_id,item_id,quantity,reason) values(v_buyer,v_item,v_quantity,'player_market_buy');
  select name into v_name from public.item_catalog where id=v_item;
  insert into public.activities(owner_id,kind,message) values(v_buyer,'market','Membeli '||v_quantity||' × '||v_name||' dari warga'),(v_seller,'market','Menjual '||v_quantity||' × '||v_name||' seharga '||v_total||' WGC');
  return jsonb_build_object('name',v_name,'quantity',v_quantity,'total',v_total);
end; $$;

create or replace function public.cancel_player_market_listing(p_listing uuid)
returns text language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_item uuid; v_quantity integer; v_name text;
begin
  if v_user is null then raise exception 'Masuk terlebih dahulu.'; end if;
  select item_id,quantity into v_item,v_quantity from public.player_market_listings
    where id=p_listing and seller_id=v_user and status='active' for update;
  if v_item is null then raise exception 'Lapak aktif tidak ditemukan.'; end if;
  insert into public.inventory(owner_id,item_id,quantity) values(v_user,v_item,v_quantity)
    on conflict(owner_id,item_id) do update set quantity=public.inventory.quantity+excluded.quantity,updated_at=now();
  update public.player_market_listings set status='cancelled',closed_at=now() where id=p_listing;
  insert into public.item_ledger(owner_id,item_id,quantity,reason) values(v_user,v_item,v_quantity,'player_market_cancel');
  select name into v_name from public.item_catalog where id=v_item;
  insert into public.activities(owner_id,kind,message) values(v_user,'market','Mengambil kembali '||v_quantity||' × '||v_name||' dari lapak');
  return v_name;
end; $$;

revoke all on function public.create_player_market_listing(uuid,integer,bigint) from public,anon;
revoke all on function public.buy_player_market_listing(uuid) from public,anon;
revoke all on function public.cancel_player_market_listing(uuid) from public,anon;
grant execute on function public.create_player_market_listing(uuid,integer,bigint),public.buy_player_market_listing(uuid),public.cancel_player_market_listing(uuid) to authenticated;
