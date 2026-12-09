-- Babbo Natale Segreto: il "wrap" di fine evento (personale + recap del gruppo + podio).
-- Da eseguire DOPO 007_admin_profilo.sql (si può rieseguire).
-- Disponibile solo quando l'organizzatore ha pubblicato la classifica: solo allora si svela chi ha regalato a chi.

create or replace function public.wrap(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.members; g public.groups;
begin
  select * into m from members where token = p_token;
  if not found then raise exception 'Profilo non trovato'; end if;
  select * into g from groups where id = m.group_id;
  if g.phase <> 'classifica' then raise exception 'Il wrap arriva quando esce la classifica'; end if;
  return jsonb_build_object('group', g.name, 'date', g.exchange_date, 'me', m.name,
    'members', coalesce((select jsonb_agg(jsonb_build_object(
        'name', x.name, 'photo', x.photo, 'profile', x.profile,
        'to', t.name, 'gift', x.gift, 'spent', x.spent, 'affinity', x.affinity, 'vote', x.vote,
        'total', coalesce(x.affinity,0) + coalesce(x.vote,0))
      order by coalesce(x.affinity,0) + coalesce(x.vote,0) desc, x.vote desc nulls last, x.affinity desc nulls last, x.name)
      from members x left join members t on t.id = x.gives_to
      where x.group_id = m.group_id), '[]'));
end $$;

grant execute on function public.wrap(uuid) to anon, authenticated;
