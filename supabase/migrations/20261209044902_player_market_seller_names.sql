-- Expose only the character names needed to label active public listings.
create view public.market_seller_names as
select p.id,p.character_name
from public.profiles p
where p.id=auth.uid()
   or exists(
     select 1 from public.player_market_listings l
     where l.seller_id=p.id and l.status='active'
   );

revoke all on public.market_seller_names from public,anon;
grant select on public.market_seller_names to authenticated;
