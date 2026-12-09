-- Babbo Natale Segreto: la tavernetta, dove ognuno vede le cartoline del proprio gruppo.
-- Da eseguire DOPO 004_voti.sql (si può rieseguire).
-- Si entra solo con il proprio profilo completo (interessi + almeno un desiderio).
-- Non rivela mai chi ha pescato chi.

create or replace function public.tavernetta(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.members; g public.groups;
begin
  select * into m from members where token = p_token;
  if not found then raise exception 'Profilo non trovato'; end if;
  if coalesce(trim(m.profile->>'i'), '') = '' or jsonb_array_length(coalesce(m.profile->'w', '[]')) = 0 then
    raise exception 'Completa interessi e lista dei desideri per entrare nella tavernetta';
  end if;
  select * into g from groups where id = m.group_id;
  return jsonb_build_object('group', g.name, 'date', g.exchange_date,
    'members', coalesce((select jsonb_agg(jsonb_build_object(
        'name', x.name, 'photo', x.photo, 'profile', x.profile, 'me', x.id = m.id,
        'complete', coalesce(trim(x.profile->>'i'), '') <> '' and jsonb_array_length(coalesce(x.profile->'w', '[]')) > 0)
      order by x.id = m.id desc, x.created_at)
      from members x where x.group_id = m.group_id), '[]'));
end $$;

grant execute on function public.tavernetta(uuid) to anon, authenticated;
