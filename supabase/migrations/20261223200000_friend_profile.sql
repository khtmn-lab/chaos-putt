-- Profil eines Freundes: nur, was die Profilseite zeigt. null = nicht befreundet
create function public.friend_profile(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform private.limit_user('profile', 600, interval '1 hour');
  if not exists (select 1 from public.friendships f where f.a = least(me, p_id) and f.b = greatest(me, p_id)) then
    return null;
  end if;
  return (
    select coalesce(jsonb_object_agg(e.key, case
      -- angefangene Runden gehen niemanden etwas an
      when e.key = 'cp-campaigns' and jsonb_typeof(e.value) = 'object' then (
        select coalesce(jsonb_object_agg(c.key, jsonb_build_object('total', c.value -> 'total')), '{}')
        from jsonb_each(e.value) c where jsonb_typeof(c.value) = 'object'
      )
      else e.value
    end), '{}')
    from public.profiles p
    left join public.progress g on g.user_id = p.id
    left join lateral jsonb_each(g.data) e on e.key in
      ('cp-campaigns', 'cp-found', 'cp-stats', 'cp-skin', 'cp-color', 'cp-owns', 'cp-title', 'cp-tag')
    where p.id = p_id and e.key is not null
  );
end;
$$;

revoke execute on function public.friend_profile(uuid) from public, anon;
grant execute on function public.friend_profile(uuid) to authenticated;
