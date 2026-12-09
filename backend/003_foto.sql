-- Babbo Natale Segreto: foto profilo (JPEG piccole, salvate nel database, mai nel repo).
-- Da eseguire DOPO 002_regole_coppie.sql (si può rieseguire).

alter table public.members add column if not exists photo text
  check (photo is null or (photo like 'data:image/jpeg;base64,%' and char_length(photo) <= 300000));

create or replace function public._check_photo(p text) returns text
language plpgsql immutable as $$
begin
  if p is null or p = '' then return null; end if;
  if p not like 'data:image/jpeg;base64,%' or char_length(p) > 300000 then raise exception 'Foto non valida o troppo grande'; end if;
  return p;
end $$;

-- il partecipante cambia la propria foto (anche dopo il sorteggio)
create or replace function public.set_photo(p_token uuid, p_photo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update members set photo = _check_photo(p_photo) where token = p_token;
  if not found then raise exception 'Profilo non trovato'; end if;
end $$;

create or replace function public.admin_set_photo(p_member uuid, p_photo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  update members set photo = _check_photo(p_photo) where id = p_member;
end $$;

create or replace function public.get_me(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.members; g public.groups; t public.members; n int;
begin
  select * into m from members where token = p_token;
  if not found then raise exception 'Profilo non trovato'; end if;
  select * into g from groups where id = m.group_id;
  select count(*) into n from members where group_id = g.id;
  if g.drawn and m.gives_to is not null then select * into t from members where id = m.gives_to; end if;
  return jsonb_build_object('name', m.name, 'profile', m.profile, 'photo', m.photo, 'group', g.name,
    'count', n, 'drawn', g.drawn, 'rules', g.rules, 'date', g.exchange_date,
    'target', case when t.id is null then null
                   else jsonb_build_object('name', t.name, 'profile', t.profile, 'photo', t.photo) end);
end $$;

create or replace function public.admin_overview()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', g.id, 'name', g.name, 'key', g.key, 'drawn', g.drawn, 'created', g.created_at,
      'rules', g.rules, 'date', g.exchange_date,
      'members', coalesce((select jsonb_agg(jsonb_build_object(
          'id', m.id, 'name', m.name, 'photo', m.photo,
          'complete', (m.profile->>'i') <> '' and jsonb_array_length(m.profile->'w') > 0,
          'budget', m.profile->'b') order by m.created_at)
        from members m where m.group_id = g.id), '[]'),
      'exclusions', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'a', ma.name, 'b', mb.name) order by ma.name)
        from exclusions e join members ma on ma.id = e.a join members mb on mb.id = e.b
        where e.group_id = g.id), '[]')) order by g.created_at desc)
    from groups g), '[]');
end $$;

revoke all on function public._check_photo(text) from public, anon, authenticated;
grant execute on function public.set_photo(uuid,text), public.get_me(uuid) to anon, authenticated;
revoke execute on function public.admin_set_photo(uuid,text) from public, anon;
grant execute on function public.admin_set_photo(uuid,text) to authenticated;
