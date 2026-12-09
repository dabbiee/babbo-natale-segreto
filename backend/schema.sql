-- Babbo Natale Segreto: schema Supabase
-- Esegui TUTTO questo file nel "SQL Editor" di Supabase (una volta).
-- Le tabelle sono chiuse (RLS senza policy): si accede solo tramite le funzioni qui sotto.

create table if not exists public.admins (user_id uuid primary key);
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  key text not null unique check (key = upper(key) and char_length(key) between 4 and 24),
  drawn boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  name text not null,
  profile jsonb not null,
  gives_to uuid references public.members(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (group_id, name)
);
alter table public.admins  enable row level security;
alter table public.groups  enable row level security;
alter table public.members enable row level security;
revoke all on public.admins, public.groups, public.members from anon, authenticated;

-- ---------- validazione profilo (budget massimo 20 euro) ----------
create or replace function public._clean_profile(p jsonb) returns jsonb
language plpgsql immutable as $$
declare w jsonb; b numeric;
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'profilo non valido'; end if;
  b := least(20, greatest(1, coalesce((p->>'b')::numeric, 20)));
  select coalesce(jsonb_agg(left(trim(x), 100)), '[]') into w
    from (select x from jsonb_array_elements_text(
            case when jsonb_typeof(p->'w') = 'array' then p->'w' else '[]'::jsonb end) x
          where trim(x) <> '' limit 5) s;
  return jsonb_build_object('i', left(coalesce(p->>'i',''), 400), 'w', w, 'b', b,
                            'e', left(coalesce(p->>'e',''), 120));
end $$;

create or replace function public._is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- funzioni per i partecipanti (anon) ----------
create or replace function public.join_group(p_key text, p_name text, p_profile jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g public.groups; m public.members;
begin
  select * into g from groups where key = upper(trim(p_key));
  if not found then raise exception 'Chiave non valida'; end if;
  if g.drawn then raise exception 'Il sorteggio di questo gruppo è già stato fatto'; end if;
  if char_length(trim(p_name)) not between 1 and 40 then raise exception 'Nome non valido'; end if;
  if exists (select 1 from members where group_id = g.id and lower(name) = lower(trim(p_name))) then
    raise exception 'Nel gruppo c''è già una persona con questo nome'; end if;
  insert into members(group_id, name, profile)
    values (g.id, trim(p_name), _clean_profile(p_profile)) returning * into m;
  return jsonb_build_object('token', m.token, 'group', g.name);
end $$;

create or replace function public.update_profile(p_token uuid, p_profile jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  update members m set profile = _clean_profile(p_profile)
   where m.token = p_token and not (select drawn from groups where id = m.group_id);
  if not found then raise exception 'Non modificabile (token errato o sorteggio già fatto)'; end if;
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
  return jsonb_build_object('name', m.name, 'profile', m.profile, 'group', g.name,
    'count', n, 'drawn', g.drawn,
    'target', case when t.id is null then null
                   else jsonb_build_object('name', t.name, 'profile', t.profile) end);
end $$;

-- ---------- funzioni admin (serve login + riga in public.admins) ----------
create or replace function public.admin_check() returns boolean
language sql stable security definer set search_path = public as $$ select _is_admin(); $$;

create or replace function public.admin_create_group(p_name text, p_key text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare k text; g public.groups;
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  k := upper(trim(coalesce(nullif(p_key,''), substr(replace(gen_random_uuid()::text,'-',''),1,8))));
  insert into groups(name, key) values (trim(p_name), k) returning * into g;
  return jsonb_build_object('id', g.id, 'name', g.name, 'key', g.key);
end $$;

create or replace function public.admin_overview()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', g.id, 'name', g.name, 'key', g.key, 'drawn', g.drawn, 'created', g.created_at,
      'members', coalesce((select jsonb_agg(jsonb_build_object(
          'id', m.id, 'name', m.name,
          'complete', (m.profile->>'i') <> '' and jsonb_array_length(m.profile->'w') > 0,
          'budget', m.profile->'b') order by m.created_at)
        from members m where m.group_id = g.id), '[]')) order by g.created_at desc)
    from groups g), '[]');
end $$;

create or replace function public.admin_draw(p_group uuid)
returns void language plpgsql security definer set search_path = public as $$
declare ids uuid[]; n int; i int;
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  select array_agg(id order by random()) into ids from members where group_id = p_group;
  n := coalesce(array_length(ids,1), 0);
  if n < 3 then raise exception 'Servono almeno 3 partecipanti'; end if;
  if (select drawn from groups where id = p_group) then raise exception 'Già sorteggiato'; end if;
  for i in 1..n loop  -- un unico anello: nessuno pesca se stesso
    update members set gives_to = ids[case when i = n then 1 else i + 1 end] where id = ids[i];
  end loop;
  update groups set drawn = true where id = p_group;
end $$;

create or replace function public.admin_reset_draw(p_group uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  update members set gives_to = null where group_id = p_group;
  update groups set drawn = false where id = p_group;
end $$;

create or replace function public.admin_remove_member(p_member uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  if (select g.drawn from groups g join members m on m.group_id = g.id where m.id = p_member) then
    raise exception 'Azzera prima il sorteggio'; end if;
  delete from members where id = p_member;
end $$;

create or replace function public.admin_delete_group(p_group uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  delete from groups where id = p_group;
end $$;

-- permessi: funzioni interne chiuse, le altre aperte (le admin si bloccano da sole)
revoke all on function public._clean_profile(jsonb), public._is_admin() from public, anon, authenticated;
grant execute on function public.join_group(text,text,jsonb), public.update_profile(uuid,jsonb),
  public.get_me(uuid) to anon, authenticated;
revoke execute on function public.admin_check(), public.admin_create_group(text,text), public.admin_overview(),
  public.admin_draw(uuid), public.admin_reset_draw(uuid), public.admin_remove_member(uuid),
  public.admin_delete_group(uuid) from public, anon;
grant execute on function public.admin_check(), public.admin_create_group(text,text), public.admin_overview(),
  public.admin_draw(uuid), public.admin_reset_draw(uuid), public.admin_remove_member(uuid),
  public.admin_delete_group(uuid) to authenticated;

-- DOPO aver creato il tuo utente admin in Authentication > Users, esegui (con la TUA email):
--   insert into public.admins select id from auth.users where email = 'LA-TUA-EMAIL';
