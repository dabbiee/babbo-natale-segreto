-- Babbo Natale Segreto: regole del gruppo e coppie bloccate.
-- Da eseguire DOPO schema.sql (si può rieseguire senza danni).

alter table public.groups add column if not exists rules text not null default ''
  check (char_length(rules) <= 1000);
alter table public.groups add column if not exists exchange_date date;

create table if not exists public.exclusions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  a uuid not null references public.members(id) on delete cascade,
  b uuid not null references public.members(id) on delete cascade,
  check (a <> b)
);
create unique index if not exists exclusions_pair on public.exclusions (group_id, least(a,b), greatest(a,b));
alter table public.exclusions enable row level security;
revoke all on public.exclusions from anon, authenticated;

-- ---------- partecipanti: vedono anche regole e data ----------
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
    'count', n, 'drawn', g.drawn, 'rules', g.rules, 'date', g.exchange_date,
    'target', case when t.id is null then null
                   else jsonb_build_object('name', t.name, 'profile', t.profile) end);
end $$;

-- ---------- admin ----------
create or replace function public.admin_set_rules(p_group uuid, p_rules text, p_date date)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  update groups set rules = left(coalesce(p_rules,''), 1000), exchange_date = p_date where id = p_group;
end $$;

create or replace function public.admin_add_exclusion(p_a uuid, p_b uuid)
returns void language plpgsql security definer set search_path = public as $$
declare ga uuid; gb uuid;
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  select group_id into ga from members where id = p_a;
  select group_id into gb from members where id = p_b;
  if ga is null or ga is distinct from gb then raise exception 'Le due persone devono essere nello stesso gruppo'; end if;
  if p_a = p_b then raise exception 'Scegli due persone diverse'; end if;
  if (select drawn from groups where id = ga) then raise exception 'Azzera prima il sorteggio'; end if;
  insert into exclusions(group_id, a, b) values (ga, p_a, p_b) on conflict do nothing;
end $$;

create or replace function public.admin_remove_exclusion(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  if (select g.drawn from groups g join exclusions e on e.group_id = g.id where e.id = p_id) then
    raise exception 'Azzera prima il sorteggio'; end if;
  delete from exclusions where id = p_id;
end $$;

create or replace function public.admin_overview()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', g.id, 'name', g.name, 'key', g.key, 'drawn', g.drawn, 'created', g.created_at,
      'rules', g.rules, 'date', g.exchange_date,
      'members', coalesce((select jsonb_agg(jsonb_build_object(
          'id', m.id, 'name', m.name,
          'complete', (m.profile->>'i') <> '' and jsonb_array_length(m.profile->'w') > 0,
          'budget', m.profile->'b') order by m.created_at)
        from members m where m.group_id = g.id), '[]'),
      'exclusions', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'a', ma.name, 'b', mb.name) order by ma.name)
        from exclusions e join members ma on ma.id = e.a join members mb on mb.id = e.b
        where e.group_id = g.id), '[]')) order by g.created_at desc)
    from groups g), '[]');
end $$;

-- sorteggio che rispetta le coppie bloccate (in entrambe le direzioni)
create or replace function public.admin_draw(p_group uuid)
returns void language plpgsql security definer set search_path = public as $$
declare ids uuid[]; tgt uuid[]; bad text[]; n int; i int; j int; tries int; ok boolean; tmp uuid;
begin
  if not _is_admin() then raise exception 'Non autorizzato'; end if;
  if (select drawn from groups where id = p_group) then raise exception 'Già sorteggiato'; end if;
  select array_agg(id) into ids from members where group_id = p_group;
  n := coalesce(array_length(ids,1), 0);
  if n < 3 then raise exception 'Servono almeno 3 partecipanti'; end if;
  select coalesce(array_agg(x), '{}') into bad from (
    select e.a::text || '>' || e.b::text x from exclusions e where e.group_id = p_group
    union all select e.b::text || '>' || e.a::text from exclusions e where e.group_id = p_group) s;
  for tries in 1..20000 loop
    -- mescola i partecipanti e i destinatari (Fisher-Yates)
    tgt := ids;
    for i in reverse n..2 loop
      j := 1 + floor(random() * i)::int; tmp := tgt[i]; tgt[i] := tgt[j]; tgt[j] := tmp;
    end loop;
    ok := true;
    for i in 1..n loop
      if tgt[i] = ids[i] or (ids[i]::text || '>' || tgt[i]::text) = any(bad) then ok := false; exit; end if;
    end loop;
    if ok then
      for i in 1..n loop update members set gives_to = tgt[i] where id = ids[i]; end loop;
      update groups set drawn = true where id = p_group;
      return;
    end if;
  end loop;
  raise exception 'Con queste coppie bloccate il sorteggio non è possibile: togline qualcuna';
end $$;

revoke execute on function public.admin_set_rules(uuid,text,date), public.admin_add_exclusion(uuid,uuid),
  public.admin_remove_exclusion(uuid) from public, anon;
grant execute on function public.admin_set_rules(uuid,text,date), public.admin_add_exclusion(uuid,uuid),
  public.admin_remove_exclusion(uuid) to authenticated;
grant execute on function public.get_me(uuid) to anon, authenticated;
