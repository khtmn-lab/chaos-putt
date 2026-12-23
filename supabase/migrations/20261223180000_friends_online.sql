-- Freunde online: wer gerade da ist, und Einladungen in die eigene Lobby.
-- Beides gilt nur für Minuten und gehört darum nicht ins Backup.
create table private.online (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  seen_at timestamptz not null default now(),
  -- Nur bei öffentlichen Lobbys gesetzt: ein privater Code geht nur per Einladung raus
  room_code text check (room_code ~ '^[A-Z0-9]{5}$'),
  playing boolean not null default false
);

create table private.invites (
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  room_code text not null check (room_code ~ '^[A-Z0-9]{5}$'),
  created_at timestamptz not null default now(),
  primary key (from_id, to_id)
);
create index invites_to_idx on private.invites (to_id);
alter table private.online enable row level security;
alter table private.invites enable row level security;
revoke all on private.online, private.invites from public, anon, authenticated;

-- Meldet mich als online und gibt zurück, welche Freunde da sind und wer mich eingeladen hat
create function public.friends_online(p_code text, p_playing boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  -- alle 15 Sekunden, auch in mehreren Tabs
  perform private.limit_user('online', 1500, interval '1 hour');
  insert into private.online as o (user_id, seen_at, room_code, playing)
  select p.id, now(), p_code, coalesce(p_playing, false) from public.profiles p where p.id = me
  on conflict (user_id) do update set seen_at = excluded.seen_at, room_code = excluded.room_code, playing = excluded.playing;
  return jsonb_build_object(
    'friends', (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'code', o.room_code, 'playing', o.playing) order by lower(p.name)), '[]')
      from public.friendships f
      join public.profiles p on p.id = case when f.a = me then f.b else f.a end
      join private.online o on o.user_id = p.id and o.seen_at > now() - interval '50 seconds'
      where me in (f.a, f.b)
    ),
    'invites', (
      select coalesce(jsonb_agg(jsonb_build_object('name', p.name, 'code', i.room_code, 'at', floor(extract(epoch from i.created_at))) order by i.created_at), '[]')
      from private.invites i
      join public.profiles p on p.id = i.from_id
      -- wer nicht mehr befreundet ist, lädt auch nicht mehr ein
      join public.friendships f on f.a = least(i.from_id, me) and f.b = greatest(i.from_id, me)
      where i.to_id = me and i.created_at > now() - interval '3 minutes'
    )
  );
end;
$$;

-- Freund in die eigene Lobby einladen. false = nicht befreundet
create function public.invite_friend(p_id uuid, p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform private.limit_user('invite', 60, interval '1 hour');
  if not exists (select 1 from public.friendships f where f.a = least(me, p_id) and f.b = greatest(me, p_id)) then
    return false;
  end if;
  delete from private.invites where created_at < now() - interval '1 hour';
  insert into private.invites (from_id, to_id, room_code) values (me, p_id, p_code)
  on conflict (from_id, to_id) do update set room_code = excluded.room_code, created_at = now();
  return true;
end;
$$;

revoke execute on function public.friends_online(text, boolean), public.invite_friend(uuid, text) from public, anon;
grant execute on function public.friends_online(text, boolean), public.invite_friend(uuid, text) to authenticated;
