-- REVIEW DRAFT ONLY — do not apply to production.
-- Use only after validating these policies in a separate Supabase development project.
-- The channel payload carries ephemeral movement only; it does not carry profile or wallet data.

create policy "stage3 district realtime receive"
on realtime.messages
for select
to authenticated
using (
  extension in ('broadcast', 'presence')
  and exists (
    select 1
    from public.districts as district
    where realtime.topic() = 'district:' || district.id::text
  )
);

create policy "stage3 district realtime send"
on realtime.messages
for insert
to authenticated
with check (
  extension in ('broadcast', 'presence')
  and exists (
    select 1
    from public.districts as district
    where realtime.topic() = 'district:' || district.id::text
  )
);
