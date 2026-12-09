-- Babbo Natale Segreto: l'organizzatore crea una persona e le manda un link d'accesso monouso.
-- Da eseguire DOPO 005_tavernetta.sql (si può rieseguire).
-- Aprendo il link la persona riceve un accesso NUOVO: il link e ogni copia vecchia dell'accesso smettono di funzionare.

alter table public.members add column if not exists claim_code uuid unique;
alter table public.members add column if not exists claim_expires timestamptz;

-- l'organizzatore aggiunge una persona al gruppo (profilo vuoto, lo completerà lei)
create or replace function public.admin_add_member(p_group uuid, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare g public.groups; mid uuid;
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  select * into g from groups where id = p_group;
  if not found then raise exception 'Gruppo non trovato'; end if;
  if g.drawn then raise exception 'Il sorteggio è già stato fatto: azzeralo prima di aggiungere persone'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 1 and 40 then raise exception 'Nome non valido'; end if;
  if exists (select 1 from members where group_id = g.id and lower(name) = lower(trim(p_name))) then
    raise exception 'Nel gruppo c''è già una persona con questo nome'; end if;
  insert into members(group_id, name, profile) values (g.id, trim(p_name), _clean_profile('{}'::jsonb)) returning id into mid;
  return mid;
end $$;

-- l'organizzatore genera (o rigenera) il link d'accesso: valido 30 giorni, una sola volta
create or replace function public.admin_access_link(p_member uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare c uuid := gen_random_uuid();
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  update members set claim_code = c, claim_expires = now() + interval '30 days' where id = p_member;
  if not found then raise exception 'Persona non trovata'; end if;
  return c;
end $$;

-- la persona apre il link: riceve un accesso nuovo, il link si consuma
create or replace function public.claim_member(p_code uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.members; g public.groups; t uuid := gen_random_uuid();
begin
  select * into m from members where claim_code = p_code and claim_expires > now();
  if not found then raise exception 'Link non valido o già usato: chiedine uno nuovo a chi organizza'; end if;
  update members set token = t, claim_code = null, claim_expires = null where id = m.id;
  select * into g from groups where id = m.group_id;
  return jsonb_build_object('token', t, 'group', g.name, 'name', m.name);
end $$;

grant execute on function public.claim_member(uuid) to anon, authenticated;
revoke execute on function public.admin_add_member(uuid,text), public.admin_access_link(uuid) from public, anon;
grant execute on function public.admin_add_member(uuid,text), public.admin_access_link(uuid) to authenticated;
