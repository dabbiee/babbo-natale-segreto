-- Babbo Natale Segreto: l'organizzatore può leggere e scrivere il profilo di una persona (prima del sorteggio).
-- Da eseguire DOPO 006_link_accesso.sql (si può rieseguire).

create or replace function public.admin_get_profile(p_member uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p jsonb;
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  select profile into p from members where id = p_member;
  if not found then raise exception 'Persona non trovata'; end if;
  return p;
end $$;

create or replace function public.admin_update_profile(p_member uuid, p_profile jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  update members m set profile = _clean_profile(p_profile)
   where m.id = p_member and not (select drawn from groups where id = m.group_id);
  if not found then raise exception 'Non modificabile (persona non trovata o sorteggio già fatto)'; end if;
end $$;

revoke all on function public.admin_get_profile(uuid), public.admin_update_profile(uuid, jsonb) from public, anon;
grant execute on function public.admin_get_profile(uuid), public.admin_update_profile(uuid, jsonb) to authenticated;
