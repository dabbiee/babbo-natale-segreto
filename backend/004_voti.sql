-- Babbo Natale Segreto: regalo dichiarato, affinità (1-3), voto del festeggiato (1-4) e classifica.
-- Da eseguire DOPO 003_foto.sql (si può rieseguire).

alter table public.groups add column if not exists phase text not null default 'raccolta';
do $$ begin
  alter table public.groups add constraint groups_phase_chk check (phase in ('raccolta','voto','classifica'));
exception when duplicate_object then null; end $$;

alter table public.members add column if not exists gift text check (gift is null or char_length(gift) between 2 and 200);
alter table public.members add column if not exists spent numeric(7,2) check (spent is null or spent between 0 and 1000);
alter table public.members add column if not exists affinity smallint check (affinity is null or affinity between 1 and 3);
alter table public.members add column if not exists vote smallint check (vote is null or vote between 1 and 4);  -- voto ricevuto da chi ha avuto il regalo

-- parole significative (radice di 4 lettere) di un testo
create or replace function public._parole(t text) returns text[]
language sql immutable as $$
  select coalesce(array_agg(distinct left(w, 4)), '{}')
  from regexp_split_to_table(lower(coalesce(t, '')), '[^a-zàèéìòù]+') w
  where char_length(w) >= 4
    and w <> all (array['della','delle','dello','degli','alla','alle','allo','nella','nelle','sono','come','anche',
      'molto','molti','molte','questo','questa','quello','quella','tipo','cosa','cose','regalo','regali','natale',
      'fatto','fatta','fatti','bello','bella','belli','belle','tanto','tanti','tutto','tutti','ogni','oppure',
      'qualcosa','qualsiasi','genere','piace','piacciono','amo','adoro','vorrei','magari','anche','solo','sempre'])
$$;

-- affinità: 3 = nella lista dei desideri, 2 = legato agli interessi, 1 = nessun legame; -1 se fuori budget (minimo 1)
create or replace function public._affinita(p_gift text, p_profile jsonb, p_spent numeric) returns smallint
language plpgsql immutable as $$
declare g text[] := public._parole(p_gift); s int;
begin
  s := case
    when g && public._parole((select string_agg(x, ' ') from jsonb_array_elements_text(coalesce(p_profile->'w','[]')) x)) then 3
    when g && public._parole(p_profile->>'i') then 2
    else 1 end;
  if p_spent > coalesce((p_profile->>'b')::numeric, 20) then s := greatest(1, s - 1); end if;
  return s;
end $$;

-- chi ha fatto il regalo lo dichiara (prima della classifica): torna l'affinità
create or replace function public.report_gift(p_token uuid, p_gift text, p_spent numeric)
returns smallint language plpgsql security definer set search_path = public as $$
declare m public.members; g public.groups; t public.members; a smallint;
begin
  select * into m from members where token = p_token;
  if not found then raise exception 'Profilo non trovato'; end if;
  select * into g from groups where id = m.group_id;
  if not g.drawn or m.gives_to is null then raise exception 'Il sorteggio non è ancora stato fatto'; end if;
  if g.phase = 'classifica' then raise exception 'La classifica è già uscita: il regalo non si può più cambiare'; end if;
  if char_length(trim(coalesce(p_gift,''))) < 2 then raise exception 'Scrivi che regalo hai fatto'; end if;
  if p_spent is null or p_spent < 0 or p_spent > 1000 then raise exception 'Importo non valido'; end if;
  select * into t from members where id = m.gives_to;
  a := _affinita(p_gift, t.profile, p_spent);
  update members set gift = left(trim(p_gift), 200), spent = round(p_spent, 2), affinity = a where id = m.id;
  return a;
end $$;

-- chi ha ricevuto il regalo vota chi glielo ha fatto (solo in fase di voto)
create or replace function public.vote_gift(p_token uuid, p_stars int)
returns void language plpgsql security definer set search_path = public as $$
declare m public.members; g public.groups;
begin
  select * into m from members where token = p_token;
  if not found then raise exception 'Profilo non trovato'; end if;
  select * into g from groups where id = m.group_id;
  if g.phase <> 'voto' then raise exception 'Le votazioni non sono aperte'; end if;
  if p_stars not between 1 and 4 then raise exception 'Il voto va da 1 a 4'; end if;
  update members set vote = p_stars where gives_to = m.id and group_id = m.group_id;
  if not found then raise exception 'Nessun regalo da votare'; end if;
end $$;

create or replace function public._classifica(p_group uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'photo', photo, 'gift', gift, 'spent', spent,
      'affinity', affinity, 'vote', vote, 'total', coalesce(affinity,0) + coalesce(vote,0))
    order by coalesce(affinity,0) + coalesce(vote,0) desc, vote desc nulls last, affinity desc nulls last, name), '[]')
  from members where group_id = p_group
$$;

create or replace function public.get_me(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.members; g public.groups; t public.members; d public.members; n int;
begin
  select * into m from members where token = p_token;
  if not found then raise exception 'Profilo non trovato'; end if;
  select * into g from groups where id = m.group_id;
  select count(*) into n from members where group_id = g.id;
  if g.drawn and m.gives_to is not null then select * into t from members where id = m.gives_to; end if;
  if g.drawn and g.phase <> 'raccolta' then select * into d from members where gives_to = m.id; end if;
  return jsonb_build_object('name', m.name, 'profile', m.profile, 'photo', m.photo, 'group', g.name,
    'count', n, 'drawn', g.drawn, 'rules', g.rules, 'date', g.exchange_date, 'phase', g.phase,
    'target', case when t.id is null then null
                   else jsonb_build_object('name', t.name, 'profile', t.profile, 'photo', t.photo) end,
    'my_gift', case when m.gift is null then null
                    else jsonb_build_object('gift', m.gift, 'spent', m.spent, 'affinity', m.affinity) end,
    'received', case when d.id is null then null
                     else jsonb_build_object('name', d.name, 'photo', d.photo, 'gift', d.gift, 'vote', d.vote) end,
    'ranking', case when g.phase = 'classifica' then _classifica(g.id) else null end);
end $$;

-- ---------- admin ----------
create or replace function public.admin_set_phase(p_group uuid, p_phase text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  if p_phase not in ('raccolta','voto','classifica') then raise exception 'Fase non valida'; end if;
  if not (select drawn from groups where id = p_group) then raise exception 'Fai prima il sorteggio'; end if;
  update groups set phase = p_phase where id = p_group;
end $$;

create or replace function public.admin_reset_draw(p_group uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  update members set gives_to = null, gift = null, spent = null, affinity = null, vote = null where group_id = p_group;
  update groups set drawn = false, phase = 'raccolta' where id = p_group;
end $$;

create or replace function public.admin_overview()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', g.id, 'name', g.name, 'key', g.key, 'drawn', g.drawn, 'created', g.created_at,
      'rules', g.rules, 'date', g.exchange_date, 'phase', g.phase,
      'members', coalesce((select jsonb_agg(jsonb_build_object(
          'id', m.id, 'name', m.name, 'photo', m.photo,
          'complete', (m.profile->>'i') <> '' and jsonb_array_length(m.profile->'w') > 0,
          'budget', m.profile->'b',
          'gift_done', m.gift is not null,
          'voted', exists (select 1 from members x where x.gives_to = m.id and x.vote is not null)) order by m.created_at)
        from members m where m.group_id = g.id), '[]'),
      'exclusions', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'a', ma.name, 'b', mb.name) order by ma.name)
        from exclusions e join members ma on ma.id = e.a join members mb on mb.id = e.b
        where e.group_id = g.id), '[]'),
      'ranking', case when g.phase = 'classifica' then _classifica(g.id) else null end) order by g.created_at desc)
    from groups g), '[]');
end $$;

revoke all on function public._parole(text), public._affinita(text,jsonb,numeric), public._classifica(uuid)
  from public, anon, authenticated;
grant execute on function public.report_gift(uuid,text,numeric), public.vote_gift(uuid,int), public.get_me(uuid)
  to anon, authenticated;
revoke execute on function public.admin_set_phase(uuid,text) from public, anon;
grant execute on function public.admin_set_phase(uuid,text) to authenticated;
