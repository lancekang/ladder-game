-- Grant authenticated role usage on private schema and execute on RLS helper functions.
-- PostgREST does not expose the `private` schema, while Postgres evaluates RLS policy
-- predicates as the calling `authenticated` role.

grant usage on schema private to authenticated;
grant execute on function private.is_authenticated_dfluid() to authenticated;
grant execute on function private.is_master() to authenticated;
grant execute on function private.can_manage_squad(uuid) to authenticated;

-- Cover foreign key squad_leaders(granted_by) reported by Supabase database linter (0001).
create index if not exists squad_leaders_granted_by_idx
  on public.squad_leaders (granted_by);
