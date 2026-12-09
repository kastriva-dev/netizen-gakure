-- Friend requests, private relationship rows, and a safe name-only directory.
create table public.player_friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id<>addressee_id)
);

create unique index player_friendships_unique_pair_idx on public.player_friendships(least(requester_id,addressee_id),greatest(requester_id,addressee_id));
create index player_friendships_inbox_idx on public.player_friendships(addressee_id,status,created_at desc);
create index player_friendships_outbox_idx on public.player_friendships(requester_id,status,created_at desc);
alter table public.player_friendships enable row level security;
create policy player_friendships_read_participant on public.player_friendships for select to authenticated using(requester_id=auth.uid() or addressee_id=auth.uid());
revoke all on public.player_friendships from public,anon;
grant select on public.player_friendships to authenticated;

create view public.friend_visible_names as
select p.id,p.character_name
from public.profiles p
where p.id=auth.uid()
   or exists(
     select 1 from public.player_friendships f
     where f.status in ('pending','accepted')
       and ((f.requester_id=auth.uid() and f.addressee_id=p.id)
         or (f.addressee_id=auth.uid() and f.requester_id=p.id))
   );
revoke all on public.friend_visible_names from public,anon;
grant select on public.friend_visible_names to authenticated;

create or replace function public.search_citizens(p_query text)
returns table(id uuid,character_name text) language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_query text;
begin
  if v_user is null then raise exception 'Masuk terlebih dahulu untuk mencari warga.'; end if;
  v_query:=regexp_replace(lower(btrim(coalesce(p_query,''))),'[^[:alnum:] _-]','','g');
  if length(v_query)<3 then raise exception 'Masukkan minimal 3 huruf nama warga.'; end if;
  return query
    select p.id,p.character_name from public.profiles p
    where p.id<>v_user and lower(p.character_name) like v_query||'%'
    order by p.character_name limit 10;
end; $$;

create or replace function public.request_friend(p_target uuid)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_existing public.player_friendships; v_id uuid;
begin
  if v_user is null then raise exception 'Masuk terlebih dahulu.'; end if;
  if p_target is null or p_target=v_user then raise exception 'Pilih warga lain untuk ditambahkan.'; end if;
  if not exists(select 1 from public.profiles where id=p_target) then raise exception 'Warga tidak ditemukan.'; end if;
  select * into v_existing from public.player_friendships
    where least(requester_id,addressee_id)=least(v_user,p_target)
      and greatest(requester_id,addressee_id)=greatest(v_user,p_target)
    for update;
  if found then
    if v_existing.status='accepted' then raise exception 'Kalian sudah berteman.'; end if;
    if v_existing.status='pending' then raise exception 'Permintaan pertemanan masih menunggu jawaban.'; end if;
    update public.player_friendships set requester_id=v_user,addressee_id=p_target,status='pending',created_at=now(),updated_at=now()
      where id=v_existing.id returning id into v_id;
  else
    insert into public.player_friendships(requester_id,addressee_id) values(v_user,p_target) returning id into v_id;
  end if;
  return v_id;
end; $$;

create or replace function public.respond_friend_request(p_friendship uuid,p_accept boolean)
returns text language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_status text;
begin
  if v_user is null then raise exception 'Masuk terlebih dahulu.'; end if;
  update public.player_friendships set status=case when p_accept then 'accepted' else 'declined' end,updated_at=now()
    where id=p_friendship and addressee_id=v_user and status='pending' returning status into v_status;
  if v_status is null then raise exception 'Permintaan pertemanan tidak ditemukan.'; end if;
  return v_status;
end; $$;

create or replace function public.remove_friend(p_friendship uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Masuk terlebih dahulu.'; end if;
  delete from public.player_friendships where id=p_friendship and status='accepted' and (requester_id=v_user or addressee_id=v_user);
  if not found then raise exception 'Teman tidak ditemukan.'; end if;
  return true;
end; $$;

revoke all on function public.search_citizens(text) from public,anon;
revoke all on function public.request_friend(uuid) from public,anon;
revoke all on function public.respond_friend_request(uuid,boolean) from public,anon;
revoke all on function public.remove_friend(uuid) from public,anon;
grant execute on function public.search_citizens(text),public.request_friend(uuid),public.respond_friend_request(uuid,boolean),public.remove_friend(uuid) to authenticated;
