-- Every citizen may choose one vacant plot and receive one free starter home.
-- Existing citizens keep their selected starter plot; grant a home there if
-- they have not already built one or started construction.

insert into public.buildings(plot_id, building_type_id, owner_id)
select claim.plot_id, house.id, claim.user_id
from public.starter_claims as claim
join public.building_types as house on house.slug = 'pondok'
where not exists (
  select 1 from public.buildings as building where building.owner_id = claim.user_id
)
and not exists (
  select 1 from public.constructions as construction
  where construction.plot_id = claim.plot_id and construction.owner_id = claim.user_id
)
on conflict do nothing;

create or replace function public.claim_starter_home(p_plot uuid)
returns public.plots
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_existing_plot uuid;
  v_plot public.plots;
  v_house_type uuid;
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  perform 1 from public.profiles where id = v_user for update;
  if not found then
    raise exception 'Citizen profile unavailable';
  end if;

  select plot_id into v_existing_plot
  from public.starter_claims
  where user_id = v_user;

  if v_existing_plot is not null then
    if p_plot is distinct from v_existing_plot then
      raise exception 'Starter plot already chosen';
    end if;
    select * into v_plot from public.plots where id = v_existing_plot and owner_id = v_user;
    if v_plot.id is null then
      raise exception 'Starter plot unavailable';
    end if;
    if exists (select 1 from public.buildings where owner_id = v_user) then
      raise exception 'Starter home already received';
    end if;
    if exists (select 1 from public.constructions where plot_id = v_existing_plot and owner_id = v_user) then
      raise exception 'A home is already being built on this plot';
    end if;
  else
    if exists (select 1 from public.buildings where owner_id = v_user) then
      raise exception 'Starter home already received';
    end if;

    update public.plots
    set owner_id = v_user
    where id = p_plot and owner_id is null
    returning * into v_plot;

    if v_plot.id is null then
      raise exception 'Plot unavailable';
    end if;

    insert into public.starter_claims(user_id, plot_id)
    values (v_user, v_plot.id);
  end if;

  select id into v_house_type
  from public.building_types
  where slug = 'pondok' and cost_gem = 0
  limit 1;

  if v_house_type is null then
    raise exception 'Starter home type unavailable';
  end if;

  insert into public.buildings(plot_id, building_type_id, owner_id)
  values (v_plot.id, v_house_type, v_user);

  insert into public.activities(owner_id, kind, message)
  values (v_user, 'starter_home', 'Memilih lahan kosong dan menerima satu Rumah Warga gratis');

  return v_plot;
end;
$$;

revoke all on function public.claim_starter_plot(uuid) from public, anon, authenticated;
revoke all on function public.claim_starter_home(uuid) from public, anon;
grant execute on function public.claim_starter_home(uuid) to authenticated;
