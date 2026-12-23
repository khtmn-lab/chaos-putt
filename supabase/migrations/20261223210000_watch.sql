-- Abstürze sammeln (ohne Namen) und den Verbrauch des kostenlosen Tarifs im Blick behalten.
-- Beides sieht nur, wer in private.admins steht. Eintragen siehe README, Abschnitt „Technik“.
create table private.admins (
  user_id uuid primary key references public.profiles (id) on delete cascade
);

-- Gleiche Abstürze stehen in einer Zeile und werden gezählt
create table private.crashes (
  key text primary key,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  count integer not null default 1,
  message text not null,
  stack text not null,
  place text not null,
  browser text not null,
  build bigint not null
);
create index crashes_last_idx on private.crashes (last_at);

-- Realtime-Nachrichten pro Tag, von den Browsern gezählt (Supabase verrät die Zahl der Datenbank nicht)
create table private.message_days (
  day date primary key,
  messages bigint not null
);
alter table private.admins enable row level security;
alter table private.crashes enable row level security;
alter table private.message_days enable row level security;
revoke all on private.admins, private.crashes, private.message_days from public, anon, authenticated;

create function public.report_crash(p_message text, p_stack text, p_place text, p_browser text, p_build bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  msg text := left(regexp_replace(coalesce(p_message, ''), '[[:cntrl:]]', ' ', 'g'), 300);
  trace text := left(coalesce(p_stack, ''), 2000);
begin
  perform private.limit_caller('crash', 20, 300, interval '1 hour');
  if msg = '' then
    return;
  end if;
  insert into private.crashes as c (key, message, stack, place, browser, build)
  values (
    encode(extensions.digest(msg || '|' || left(trace, 300), 'sha256'), 'hex'),
    msg, trace, left(coalesce(p_place, ''), 80), left(coalesce(p_browser, ''), 60), greatest(coalesce(p_build, 0), 0)
  )
  on conflict (key) do update set
    count = least(c.count + 1, 1000000), last_at = now(), place = excluded.place, browser = excluded.browser, build = excluded.build;
  delete from private.crashes where key in (select x.key from private.crashes x order by x.last_at desc offset 200);
end;
$$;

create function public.count_messages(p_count integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.limit_caller('messages', 120, 3000, interval '1 hour');
  if p_count is null or p_count < 1 then
    return;
  end if;
  insert into private.message_days as m (day, messages) values ((now() at time zone 'utc')::date, least(p_count, 100000))
  on conflict (day) do update set messages = m.messages + excluded.messages;
  delete from private.message_days where day < (now() at time zone 'utc')::date - 100;
end;
$$;

-- Verbrauch und Abstürze, null = kein Admin
create function public.admin_status()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from private.admins a where a.user_id = auth.uid()) then
    return null;
  end if;
  return jsonb_build_object(
    'database', pg_catalog.pg_database_size(pg_catalog.current_database()),
    'messages', (select coalesce(sum(m.messages), 0) from private.message_days m where m.day >= date_trunc('month', now() at time zone 'utc')::date),
    'crashes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'key', c.key, 'at', floor(extract(epoch from c.last_at)), 'count', c.count, 'message', c.message, 'stack', c.stack,
        'place', c.place, 'browser', c.browser, 'build', c.build) order by c.last_at desc), '[]')
      from (select * from private.crashes order by last_at desc limit 30) c
    )
  );
end;
$$;

-- Erledigten Absturz aus der Liste nehmen
create function public.clear_crash(p_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from private.admins a where a.user_id = auth.uid()) then
    return false;
  end if;
  delete from private.crashes where key = p_key;
  return found;
end;
$$;

revoke execute on function public.report_crash(text, text, text, text, bigint), public.count_messages(integer), public.admin_status(), public.clear_crash(text) from public, anon, authenticated;
grant execute on function public.report_crash(text, text, text, text, bigint), public.count_messages(integer) to anon, authenticated;
grant execute on function public.admin_status(), public.clear_crash(text) to authenticated;
