-- Stage 2 additive schema and hardening. Apply only after reviewing the existing schema.
alter table public.profiles
  add column if not exists avatar_url text,
  add column if not exists level integer not null default 1 check(level >= 1),
  add column if not exists xp bigint not null default 0 check(xp >= 0),
  add column if not exists role text not null default 'citizen' check(role in ('citizen','admin','president'));
alter table public.activities add column if not exists job_id uuid references public.jobs(id);
create index if not exists activities_job_cooldown_idx on public.activities(owner_id,job_id,created_at desc);
create table if not exists public.constructions(
 id uuid primary key default gen_random_uuid(),
 plot_id uuid not null unique references public.plots,
 building_type_id uuid not null references public.building_types,
 owner_id uuid not null references public.profiles,
 status text not null default 'building' check(status in ('building','complete')),
 started_at timestamptz not null default now(),
 completes_at timestamptz not null
);
create table if not exists public.construction_help(
 id uuid primary key default gen_random_uuid(),
 construction_id uuid not null references public.constructions on delete cascade,
 helper_id uuid not null references public.profiles,
 helped_at timestamptz not null default now(),
 unique(construction_id,helper_id)
);
alter table public.constructions enable row level security;
alter table public.construction_help enable row level security;
create policy construction_read on public.constructions for select to anon,authenticated using(true);
create policy construction_help_read on public.construction_help for select to authenticated using(helper_id=(select auth.uid()));
create schema if not exists private;
revoke all on schema private from public,anon,authenticated;
grant usage on schema private to authenticated;
create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and role in ('admin','president'))
$$;
revoke all on function private.is_staff() from public,anon,authenticated;
grant execute on function private.is_staff() to authenticated;
-- Replace broad profile reads and updates with ownership and explicit column grants.
drop policy if exists profile_read on public.profiles;
drop policy if exists profile_insert on public.profiles;
drop policy if exists profile_update on public.profiles;
create policy profile_read_own_or_staff on public.profiles for select to authenticated
using(id=(select auth.uid()) or private.is_staff());
create policy profile_admin_list on public.profiles for select to authenticated
using(private.is_staff());
create policy profile_update_own on public.profiles for update to authenticated
using(id=(select auth.uid())) with check(id=(select auth.uid()));
revoke insert,update,delete on public.profiles from anon,authenticated;
grant select on public.profiles to authenticated;
grant update(character_name,avatar_url) on public.profiles to authenticated;
-- Enforce that a profile's profession can be selected only once via RPC.
create or replace function public.choose_profession(p_profession uuid) returns void
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 update public.profiles set profession_id=p_profession
 where id=v_user and profession_id is null
 and exists(select 1 from public.professions where id=p_profession and active);
 if not found then raise exception 'Profession unavailable or already selected'; end if;
 insert into public.activities(owner_id,kind,message)
 values(v_user,'profession','Memilih profesi pertama');
end $$;
revoke all on function public.choose_profession(uuid) from public,anon;
grant execute on function public.choose_profession(uuid) to authenticated;
-- Idempotent reward cooldown is serialized by locking the character row.
create or replace function public.take_job(p_job uuid) returns bigint
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_reward integer; v_cooldown integer;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 perform 1 from public.profiles where id=v_user for update;
 select j.reward_wgc,j.cooldown_seconds into v_reward,v_cooldown
 from public.jobs j join public.profiles p on p.profession_id=j.profession_id
 where j.id=p_job and p.id=v_user and j.active;
 if v_reward is null then raise exception 'Job unavailable for this character'; end if;
 if exists(select 1 from public.activities a where a.owner_id=v_user and a.job_id=p_job
  and a.created_at>now()-make_interval(secs=>v_cooldown)) then raise exception 'Job is cooling down'; end if;
 perform public.credit_wallet(v_user,'WGC',v_reward,'job:'||p_job::text);
 insert into public.activities(owner_id,kind,message,job_id)
 values(v_user,'job','Menyelesaikan pekerjaan dan memperoleh WGC',p_job);
 return v_reward;
end $$;
revoke all on function public.take_job(uuid) from public,anon;
grant execute on function public.take_job(uuid) to authenticated;
-- Atomically charge WGC and start construction on a plot owned by caller.
create or replace function public.start_construction(p_plot uuid,p_building_type uuid) returns public.constructions
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_cost integer; v_construction public.constructions;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select bt.cost_wgc into v_cost from public.building_types bt
 where bt.id=p_building_type and bt.cost_gem=0;
 if v_cost is null then raise exception 'Building unavailable'; end if;
 if not exists(select 1 from public.plots where id=p_plot and owner_id=v_user) then raise exception 'Plot not owned by caller'; end if;
 if exists(select 1 from public.buildings where plot_id=p_plot) or exists(select 1 from public.constructions where plot_id=p_plot) then raise exception 'Plot already has a building'; end if;
 if v_cost>0 then
  update public.wallets set balance=balance-v_cost where owner_id=v_user and currency='WGC' and balance>=v_cost;
  if not found then raise exception 'Insufficient WGC'; end if;
  insert into public.wallet_ledger(owner_id,currency,amount,reason) values(v_user,'WGC',-v_cost,'construction:'||p_building_type::text);
 end if;
 insert into public.constructions(plot_id,building_type_id,owner_id,completes_at)
 values(p_plot,p_building_type,v_user,now()+interval '1 hour') returning * into v_construction;
 insert into public.activities(owner_id,kind,message) values(v_user,'construction','Memulai pembangunan di lahan sendiri');
 return v_construction;
end $$;
revoke all on function public.start_construction(uuid,uuid) from public,anon;
grant execute on function public.start_construction(uuid,uuid) to authenticated;
-- Admins can manage public announcements; ordinary citizens remain read-only.
create policy announcements_admin_insert on public.announcements for insert to authenticated
with check(private.is_staff());
create policy announcements_admin_update on public.announcements for update to authenticated
using(private.is_staff()) with check(private.is_staff());
create policy announcements_admin_delete on public.announcements for delete to authenticated
using(private.is_staff());
create policy activities_admin_read on public.activities for select to authenticated
using(private.is_staff());
create policy wallets_admin_read on public.wallets for select to authenticated
using(private.is_staff());
create policy plots_admin_update on public.plots for update to authenticated
using(private.is_staff()) with check(private.is_staff());
create policy construction_owner_read on public.constructions for select to authenticated
using(owner_id=(select auth.uid()) or private.is_staff());
create policy help_read on public.construction_help for select to authenticated
using(helper_id=(select auth.uid()) or private.is_staff());
-- A privacy-preserving population aggregate.
create or replace function public.population_count() returns bigint
language sql stable security definer set search_path='' as $$ select count(*) from public.profiles $$;
revoke all on function public.population_count() from public;
grant execute on function public.population_count() to anon,authenticated;
create policy ledger_admin_read on public.wallet_ledger for select to authenticated using(private.is_staff());
create or replace function public.finish_construction(p_construction uuid) returns public.buildings
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_c public.constructions; v_b public.buildings;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select * into v_c from public.constructions where id=p_construction and owner_id=v_user and status='building' for update;
 if v_c.id is null then raise exception 'Construction unavailable'; end if;
 if v_c.completes_at>now() then raise exception 'Construction is not complete yet'; end if;
 insert into public.buildings(plot_id,building_type_id,owner_id)
 values(v_c.plot_id,v_c.building_type_id,v_user) returning * into v_b;
 update public.constructions set status='complete' where id=p_construction;
 insert into public.activities(owner_id,kind,message) values(v_user,'construction','Bangunan selesai dibangun');
 return v_b;
end $$;
revoke all on function public.finish_construction(uuid) from public,anon;
grant execute on function public.finish_construction(uuid) to authenticated;
create or replace function public.help_construction(p_construction uuid) returns timestamptz
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_owner uuid; v_due timestamptz;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select owner_id into v_owner from public.constructions where id=p_construction and status='building' for update;
 if v_owner is null or v_owner=v_user then raise exception 'Construction unavailable for help'; end if;
 insert into public.construction_help(construction_id,helper_id) values(p_construction,v_user);
 update public.constructions set completes_at=greatest(now(),completes_at-interval '5 minutes')
 where id=p_construction returning completes_at into v_due;
 insert into public.activities(owner_id,kind,message) values(v_user,'construction_help','Membantu pembangunan warga lain');
 return v_due;
end $$;
revoke all on function public.help_construction(uuid) from public,anon;
grant execute on function public.help_construction(uuid) to authenticated;
create policy help_admin_read on public.construction_help for select to authenticated using(private.is_staff());
