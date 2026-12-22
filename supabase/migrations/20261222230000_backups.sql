-- Tägliche Sicherung von Accounts, Spielständen, Freundschaften, Strecken und Runden.
-- Liegt im Schema „private“ und ist damit über die API nicht erreichbar. Bedienung siehe README, Abschnitt „Backups“.
create extension if not exists pg_cron;

create table private.backups (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  reason text not null
);

-- Eine Zeile pro gesicherter Tabellenzeile
create table private.backup_rows (
  backup_id bigint not null references private.backups (id) on delete cascade,
  tbl text not null,
  data jsonb not null
);
create index backup_rows_idx on private.backup_rows (backup_id, tbl);
alter table private.backups enable row level security;
alter table private.backup_rows enable row level security;
revoke all on private.backups, private.backup_rows from public, anon, authenticated, service_role;

create function private.make_backup(p_reason text default 'manual')
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id bigint;
begin
  insert into private.backups (reason) values (p_reason) returning id into new_id;
  -- Ein einziger Befehl, damit alle Tabellen denselben Stand haben
  insert into private.backup_rows (backup_id, tbl, data)
  select new_id, 'users', to_jsonb(t) from auth.users t
  union all select new_id, 'identities', to_jsonb(t) from auth.identities t
  union all select new_id, 'profiles', to_jsonb(t) from public.profiles t
  union all select new_id, 'progress', to_jsonb(t) from public.progress t
  union all select new_id, 'friendships', to_jsonb(t) from public.friendships t
  union all select new_id, 'courses', to_jsonb(t) from public.courses t
  union all select new_id, 'rounds', to_jsonb(t) from public.rounds t;
  return new_id;
end;
$$;

-- Behält 14 Tage lang jede Sicherung, danach 8 Wochen lang die vom Montag. Über 100 MB fallen
-- die ältesten weg (die Datenbank darf insgesamt 500 MB groß sein), die neuesten 3 bleiben immer.
create function private.prune_backups()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.backups
  where created_at < now() - interval '14 days'
    and (extract(isodow from created_at) <> 1 or created_at < now() - interval '56 days')
    and id not in (select b.id from private.backups b order by b.id desc limit 3);

  delete from private.backups where id in (
    select s.id
    from (
      select b.id,
        row_number() over (order by b.id desc) as place,
        sum((select coalesce(sum(pg_column_size(r.data)), 0) from private.backup_rows r where r.backup_id = b.id)) over (order by b.id desc) as bytes
      from private.backups b
    ) s
    where s.place > 3 and s.bytes > 100000000
  );
$$;

-- Holt fehlende Zeilen aus einer Sicherung zurück. Mit p_overwrite = true werden außerdem vorhandene
-- Spielstände und Strecken auf den gesicherten Stand gesetzt. Gelöscht wird nie etwas, Passwörter
-- bestehender Accounts bleiben. Mit p_name nur dieser eine Account (ohne Strecken und Runden).
create function private.restore_backup(p_id bigint, p_overwrite boolean default false, p_name text default null)
returns table (tbl text, restored bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  only_user uuid;
  cols text;
  n bigint;
  part text;
begin
  if not exists (select 1 from private.backups where id = p_id) then
    raise exception 'backup % does not exist', p_id;
  end if;
  if p_name is not null then
    select (r.data ->> 'id')::uuid into only_user from private.backup_rows r
    where r.backup_id = p_id and r.tbl = 'profiles' and lower(r.data ->> 'name') = lower(p_name);
    if only_user is null then
      raise exception 'no account % in backup %', p_name, p_id;
    end if;
  end if;
  perform private.make_backup('before restore');

  -- users_guard lässt neue Nutzer nur mit Eintrag zu
  insert into private.signup_tickets (email)
  select r.data ->> 'email' from private.backup_rows r
  where r.backup_id = p_id and r.tbl = 'users' and r.data ->> 'email' is not null
    and (only_user is null or (r.data ->> 'id')::uuid = only_user)
    and not exists (select 1 from auth.users u where u.id = (r.data ->> 'id')::uuid or u.email = r.data ->> 'email')
  on conflict (email) do update set created_at = now();

  -- Die Auth-Tabellen gehören Supabase und können sich ändern: nur Spalten, die es hier und in der Sicherung gibt
  foreach part in array array['users', 'identities'] loop
    select string_agg(format('%I', a.attname), ', ') into cols
    from pg_catalog.pg_attribute a
    where a.attrelid = ('auth.' || part)::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
      and exists (select 1 from private.backup_rows r where r.backup_id = p_id and r.tbl = part and r.data ? a.attname);
    n := 0;
    if cols is not null then
      execute format(
        'insert into auth.%1$I (%2$s) select %2$s from (
           select (jsonb_populate_record(null::auth.%1$I, r.data)).* from private.backup_rows r
           where r.backup_id = $1 and r.tbl = %1$L
             and ($2 is null or (r.data ->> %3$L)::uuid = $2)
             and case %1$L
               -- vorhandene Accounts und inzwischen neu vergebene Namen auslassen
               when ''users'' then not exists (select 1 from auth.users u where u.id = (r.data ->> ''id'')::uuid or u.email = r.data ->> ''email'')
               else exists (select 1 from auth.users u where u.id = (r.data ->> %3$L)::uuid)
             end
         ) s on conflict do nothing',
        part, cols, case part when 'users' then 'id' else 'user_id' end) using p_id, only_user;
      get diagnostics n = row_count;
    end if;
    tbl := part; restored := n; return next;
  end loop;
  delete from private.signup_tickets t
  using private.backup_rows r where r.backup_id = p_id and r.tbl = 'users' and t.email = r.data ->> 'email';

  insert into public.profiles
  select t.* from private.backup_rows r, jsonb_populate_record(null::public.profiles, r.data) t
  where r.backup_id = p_id and r.tbl = 'profiles' and (only_user is null or t.id = only_user)
    and exists (select 1 from auth.users u where u.id = t.id)
  on conflict do nothing;
  get diagnostics n = row_count; tbl := 'profiles'; restored := n; return next;

  insert into public.progress as g
  select t.* from private.backup_rows r, jsonb_populate_record(null::public.progress, r.data) t
  where r.backup_id = p_id and r.tbl = 'progress' and (only_user is null or t.user_id = only_user)
    and exists (select 1 from public.profiles p where p.id = t.user_id)
  on conflict (user_id) do update set data = excluded.data where p_overwrite and g.data is distinct from excluded.data;
  get diagnostics n = row_count; tbl := 'progress'; restored := n; return next;

  insert into public.friendships
  select t.* from private.backup_rows r, jsonb_populate_record(null::public.friendships, r.data) t
  where r.backup_id = p_id and r.tbl = 'friendships' and (only_user is null or only_user in (t.a, t.b))
    and exists (select 1 from public.profiles p where p.id = t.a)
    and exists (select 1 from public.profiles p where p.id = t.b)
  on conflict do nothing;
  get diagnostics n = row_count; tbl := 'friendships'; restored := n; return next;

  if only_user is not null then
    return;
  end if;

  insert into public.courses as c
  select t.* from private.backup_rows r, jsonb_populate_record(null::public.courses, r.data) t
  where r.backup_id = p_id and r.tbl = 'courses'
  on conflict (id) do update set name = excluded.name, author = excluded.author, holes = excluded.holes,
    data = excluded.data, updated_at = excluded.updated_at, edit_key_hash = excluded.edit_key_hash
  where p_overwrite and c.updated_at is distinct from excluded.updated_at;
  get diagnostics n = row_count; tbl := 'courses'; restored := n; return next;

  -- rounds_guard würde nach 1000 Zeilen abbrechen
  alter table public.rounds disable trigger rounds_guard;
  insert into public.rounds overriding system value
  select t.* from private.backup_rows r, jsonb_populate_record(null::public.rounds, r.data) t
  where r.backup_id = p_id and r.tbl = 'rounds'
  on conflict do nothing;
  get diagnostics n = row_count; tbl := 'rounds'; restored := n; return next;
  alter table public.rounds enable trigger rounds_guard;
  perform setval(pg_get_serial_sequence('public.rounds', 'id'), greatest((select max(id) from public.rounds), (select last_value from public.rounds_id_seq)));
end;
$$;

revoke execute on function private.make_backup(text), private.prune_backups(), private.restore_backup(bigint, boolean, text) from public, anon, authenticated, service_role;

-- Jede Nacht um 3:17 Uhr UTC. pg_cron räumt sein eigenes Protokoll nicht auf.
select cron.schedule('chaos-putt-backup', '17 3 * * *', $$
  select private.make_backup('daily');
  select private.prune_backups();
  delete from cron.job_run_details where end_time < now() - interval '30 days';
$$);

select private.make_backup('first');
