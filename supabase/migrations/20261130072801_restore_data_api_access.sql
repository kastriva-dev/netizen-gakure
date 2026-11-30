-- Restore Data API table privileges while retaining RLS as the row-level boundary.
-- Public/reference data only; RLS still filters each row.
grant select on table
  public.professions,
  public.districts,
  public.plots,
  public.buildings,
  public.building_types,
  public.announcements,
  public.government
 to anon, authenticated;

-- Authenticated access is still constrained by the per-table RLS policies.
grant select on table
  public.profiles,
  public.wallets,
  public.wallet_ledger,
  public.jobs,
  public.activities,
  public.starter_claims,
  public.constructions,
  public.construction_help
 to authenticated;

-- Announcement creation is additionally restricted by announcements_admin_insert.
grant insert on table public.announcements to authenticated;

-- A trigger function only runs through its trigger. Remove default direct EXECUTE grants.
revoke all on function public.on_signup() from public, anon, authenticated;
