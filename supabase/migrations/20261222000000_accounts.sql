-- Accounts: Name und Passwort laufen über Supabase Auth, angelegt von der Edge Function „signup“.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 16),
  -- vereinheitlichter Name (klein geschrieben), damit es jeden nur einmal gibt
  name_key text not null unique
);
create index if not exists profiles_created_idx on public.profiles (created_at);

-- Spielstand als ein JSON-Objekt, Aufbau siehe src/account/sync.ts
create table if not exists public.progress (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 50000)
);

-- Freundschaften gelten immer für beide, a ist die kleinere Id
create table if not exists public.friendships (
  a uuid not null references public.profiles (id) on delete cascade,
  b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index if not exists friendships_b_idx on public.friendships (b);

alter table public.profiles enable row level security;
alter table public.progress enable row level security;
alter table public.friendships enable row level security;

revoke all on public.profiles, public.progress, public.friendships from anon, authenticated;
grant select on public.profiles, public.friendships to authenticated;
grant select, insert, update on public.progress to authenticated;
grant select, insert, delete on public.profiles to service_role;

create policy "own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "own friendships" on public.friendships for select to authenticated using ((select auth.uid()) in (a, b));
create policy "read own progress" on public.progress for select to authenticated using (user_id = (select auth.uid()));
create policy "create own progress" on public.progress for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change own progress" on public.progress for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Freund über den Namen hinzufügen. false = diesen Namen gibt es nicht
create or replace function public.add_friend(p_name_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  other uuid;
begin
  select id into other from public.profiles where name_key = p_name_key and id <> me;
  if me is null or other is null then
    return false;
  end if;
  insert into public.friendships (a, b) values (least(me, other), greatest(me, other)) on conflict do nothing;
  return true;
end;
$$;

-- Wer zusammen in einer Runde spielt, ist danach befreundet
create or replace function public.played_with(p_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.friendships (a, b)
  select least(me.id, p.id), greatest(me.id, p.id)
  from public.profiles me
  join public.profiles p on p.id = any (p_ids[1:8]) and p.id <> me.id
  where me.id = auth.uid()
  on conflict do nothing;
$$;

create or replace function public.remove_friend(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.friendships
  where a = least(auth.uid(), p_id) and b = greatest(auth.uid(), p_id);
$$;

-- Eigene Ergebnisse und die der Freunde auf einem Kurs
create or replace function public.friend_scores(p_course text)
returns table (id uuid, name text, best jsonb, total jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name,
    coalesce(g.data -> 'cp-campaigns' -> p_course -> 'best', g.data -> 'cp-best' -> p_course),
    g.data -> 'cp-campaigns' -> p_course -> 'total'
  from public.profiles p
  left join public.progress g on g.user_id = p.id
  where p.id = auth.uid()
    or exists (
      select 1 from public.friendships f
      where (f.a = auth.uid() and f.b = p.id) or (f.b = auth.uid() and f.a = p.id)
    )
  order by lower(p.name);
$$;

revoke execute on function public.add_friend(text), public.played_with(uuid[]), public.remove_friend(uuid), public.friend_scores(text) from public, anon;
grant execute on function public.add_friend(text), public.played_with(uuid[]), public.remove_friend(uuid), public.friend_scores(text) to authenticated;
