-- Absicherung: nur nötige Rechte, Begrenzung pro Anschluss, geprüfte Daten, Registrierung nur über die Function „signup“.

-- ---------- Rechte ----------
-- Neue Tabellen und Funktionen sind ab jetzt gesperrt, bis eine Migration sie ausdrücklich freigibt.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

-- Nicht über die API erreichbar
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------- Begrenzung ----------
create table private.settings (
  id boolean primary key default true check (id),
  -- IP-Adressen werden nur mit diesem Zufallswert vermischt als Hash gespeichert
  salt text not null default encode(extensions.gen_random_bytes(32), 'hex')
);
insert into private.settings default values;

create table private.rate_limits (
  key text primary key,
  count integer not null,
  expires_at timestamptz not null
);
create index rate_limits_expires_idx on private.rate_limits (expires_at);
alter table private.settings enable row level security;
alter table private.rate_limits enable row level security;

-- true = noch erlaubt. Zählt pro Schlüssel höchstens p_max Aufrufe in p_window.
create function private.allow(p_key text, p_max integer, p_window interval)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  used integer;
begin
  if random() < 0.05 then
    delete from private.rate_limits
    where key in (select r.key from private.rate_limits r where r.expires_at < now() limit 500 for update skip locked);
  end if;
  insert into private.rate_limits as r (key, count, expires_at)
  values (p_key, 1, now() + p_window)
  on conflict (key) do update set
    count = case when r.expires_at < now() then 1 else least(r.count, p_max) + 1 end,
    expires_at = case when r.expires_at < now() then now() + p_window else r.expires_at end
  returning r.count into used;
  return used <= p_max;
end;
$$;

create function private.ip_hash(p_ip text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  -- Bei IPv6 zählt das /64-Netz, denn davon hat jeder Anschluss praktisch unbegrenzt viele Adressen
  select left(encode(extensions.digest(
    s.salt || coalesce(host(network(set_masklen(p_ip::inet, case family(p_ip::inet) when 6 then 64 else 32 end))), 'unknown'), 'sha256'), 'hex'), 32)
  from private.settings s;
$$;

-- Bricht mit „rate_limit“ ab, wenn dieser Anschluss (oder alle zusammen) zu oft anfragt.
-- cf-connecting-ip setzt Cloudflare vor Supabase, x-forwarded-for könnte der Aufrufer fälschen.
create function private.limit_caller(p_action text, p_max integer, p_total integer, p_window interval)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ip text := nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip';
begin
  if (ip is not null and not private.allow(p_action || ':' || private.ip_hash(ip), p_max, p_window))
    or not private.allow(p_action || ':all', p_total, p_window) then
    raise exception 'rate_limit' using errcode = 'P0001';
  end if;
end;
$$;

create function private.limit_user(p_action text, p_max integer, p_window interval)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.allow(p_action || ':' || auth.uid(), p_max, p_window) then
    raise exception 'rate_limit' using errcode = 'P0001';
  end if;
end;
$$;

-- ---------- Runden ----------
-- Das Spiel trägt nur ein. Lesen war offen und zeigte Raum-Codes und Namen aller Runden.
drop policy if exists "rounds are readable" on public.rounds;
revoke all on public.rounds from anon, authenticated;
grant insert (room_code, player_name, strokes, total) on public.rounds to anon, authenticated;
alter table public.rounds
  add constraint rounds_code_valid check (room_code ~ '^[A-Z0-9]{4,8}$'),
  add constraint rounds_name_valid check (player_name !~ '[[:cntrl:]]'),
  add constraint rounds_strokes_valid check (cardinality(strokes) between 1 and 18 and 0 < all (strokes) and 100 > all (strokes) and array_position(strokes, null) is null),
  add constraint rounds_total_valid check (total between -1000 and 2000);

create function private.rounds_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.limit_caller('round', 60, 1000, interval '1 hour');
  return new;
end;
$$;
create trigger rounds_guard before insert on public.rounds for each row execute function private.rounds_guard();

-- ---------- Strecken ----------
-- Schlüssel nur noch als Hash: wer die Tabelle in die Hände bekommt, kann damit nichts ändern
alter table public.courses drop constraint courses_edit_key_check;
update public.courses set edit_key = encode(extensions.digest(edit_key, 'sha256'), 'hex');
alter table public.courses rename column edit_key to edit_key_hash;
alter table public.courses
  add constraint courses_key_hash_check check (edit_key_hash ~ '^[0-9a-f]{64}$'),
  add constraint courses_clean_text_check check (name !~ '[[:cntrl:]]' and author !~ '[[:cntrl:]]'),
  add constraint courses_shape_check check (jsonb_typeof(data) = 'object' and jsonb_typeof(data -> 'holes') = 'array');

create or replace function public.publish_course(p_name text, p_author text, p_data jsonb, p_key text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  perform private.limit_caller('publish', 20, 200, interval '1 hour');
  if p_key is null or char_length(p_key) not between 32 and 80 then
    raise exception 'invalid_key';
  end if;
  -- schützt den Speicherplatz der Datenbank
  if (select count(*) from public.courses) >= 1500 then
    raise exception 'courses_full';
  end if;
  insert into public.courses (name, author, holes, data, edit_key_hash)
  values (p_name, p_author, jsonb_array_length(p_data -> 'holes'), p_data, encode(extensions.digest(p_key, 'sha256'), 'hex'))
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.update_course(p_id uuid, p_key text, p_name text, p_author text, p_data jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.limit_caller('update', 120, 1000, interval '1 hour');
  update public.courses
  set name = p_name, author = p_author, data = p_data, holes = jsonb_array_length(p_data -> 'holes'), updated_at = now()
  where id = p_id and edit_key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex');
  return found;
end;
$$;

create or replace function public.delete_course(p_id uuid, p_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.limit_caller('delete', 60, 1000, interval '1 hour');
  delete from public.courses where id = p_id and edit_key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex');
  return found;
end;
$$;

-- Zählt pro Anschluss und Strecke höchstens 6 Spiele in der Stunde, weitere werden still ignoriert
drop function public.course_played(uuid);
create function public.course_played(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ip text := nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip';
begin
  if ip is null or not private.allow('played:' || private.ip_hash(ip), 60, interval '1 hour') then
    return;
  end if;
  if private.allow('played:' || p_id || ':' || private.ip_hash(ip), 6, interval '1 hour') then
    update public.courses set plays = plays + 1 where id = p_id and plays < 2000000000;
  end if;
end;
$$;
revoke execute on function public.course_played(uuid) from public;
grant execute on function public.course_played(uuid) to anon, authenticated;

-- ---------- Spielstand ----------
-- Unmögliche Ergebnisse ablehnen (null, negativ, Gesamtzahl kleiner als die Summe der besten Löcher).
-- Ob jemand ehrlich gespielt hat, kann die Datenbank nicht wissen, denn gerechnet wird im Browser.
create function private.valid_scores(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p is null or jsonb_typeof(p) = 'null' then true
    when jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 18 then false
    else not exists (
      select 1 from jsonb_array_elements(p) v
      where case jsonb_typeof(v) when 'null' then false when 'number' then not (v::numeric between 1 and 99 and v::numeric = trunc(v::numeric)) else true end
    )
  end;
$$;

create function private.progress_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  part text;
  item record;
  total jsonb;
begin
  if auth.uid() is not null then
    perform private.limit_user('progress', 600, interval '1 hour');
  end if;
  foreach part in array array['cp-campaigns', 'cp-best'] loop
    continue when new.data -> part is null;
    if jsonb_typeof(new.data -> part) <> 'object' then
      raise exception 'invalid_progress';
    end if;
    for item in select e.key, e.value from jsonb_each(new.data -> part) e loop
      if char_length(item.key) > 64 then
        raise exception 'invalid_progress';
      end if;
      if part = 'cp-best' then
        if not private.valid_scores(item.value) then
          raise exception 'invalid_progress';
        end if;
        continue;
      end if;
      if jsonb_typeof(item.value) <> 'object' or not private.valid_scores(item.value -> 'best') or not private.valid_scores(item.value -> 'run') then
        raise exception 'invalid_progress';
      end if;
      total := item.value -> 'total';
      if total is not null and jsonb_typeof(total) <> 'null' then
        if jsonb_typeof(total) <> 'number' then
          raise exception 'invalid_progress';
        end if;
        if total::numeric not between 1 and 999
          or total::numeric < (select coalesce(sum(b::numeric), 0) from jsonb_array_elements(case jsonb_typeof(item.value -> 'best') when 'array' then item.value -> 'best' else '[]' end) b where jsonb_typeof(b) = 'number') then
          raise exception 'invalid_progress';
        end if;
      end if;
    end loop;
  end loop;
  return new;
end;
$$;
create trigger progress_guard before insert or update on public.progress for each row execute function private.progress_guard();

-- ---------- Freunde ----------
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
  -- bremst auch das Durchprobieren von Namen
  perform private.limit_user('friend', 30, interval '1 hour');
  select id into other from public.profiles where name_key = p_name_key and id <> me;
  if other is null then
    return false;
  end if;
  if (select count(*) from public.friendships where me in (a, b)) >= 200 then
    raise exception 'too_many_friends';
  end if;
  insert into public.friendships (a, b) values (least(me, other), greatest(me, other)) on conflict do nothing;
  return true;
end;
$$;

create or replace function public.remove_friend(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.limit_user('unfriend', 200, interval '1 hour');
  delete from public.friendships
  where a = least(auth.uid(), p_id) and b = greatest(auth.uid(), p_id);
end;
$$;

drop function public.played_with(uuid[]);
create function public.played_with(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.limit_user('played_with', 60, interval '1 hour');
  if (select count(*) from public.friendships where auth.uid() in (a, b)) >= 200 then
    return;
  end if;
  insert into public.friendships (a, b)
  select distinct least(me.id, p.id), greatest(me.id, p.id)
  from public.profiles me
  join public.profiles p on p.id = any (p_ids[1:8]) and p.id <> me.id
  where me.id = auth.uid()
  on conflict do nothing;
end;
$$;
revoke execute on function public.played_with(uuid[]) from public, anon;
grant execute on function public.played_with(uuid[]) to authenticated;

-- ---------- Registrierung ----------
-- Die Auth-API von Supabase nimmt auch direkte Registrierungen mit beliebigen Adressen an. Damit niemand die
-- Prüfungen der Function „signup“ umgeht, Namen blockiert oder über das Projekt Mails verschickt, braucht jeder
-- neue Nutzer einen kurz gültigen Eintrag, den nur die Function anlegen kann.
create table private.signup_tickets (
  email text primary key,
  created_at timestamptz not null default now()
);
alter table private.signup_tickets enable row level security;

create function public.begin_signup(p_email text, p_ip text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (p_ip is not null and not private.allow('signup:' || private.ip_hash(p_ip), 20, interval '1 hour'))
    or not private.allow('signup:all', 200, interval '1 hour') then
    return false;
  end if;
  delete from private.signup_tickets where created_at < now() - interval '1 minute';
  insert into private.signup_tickets (email) values (p_email)
  on conflict (email) do update set created_at = now();
  return true;
end;
$$;
revoke execute on function public.begin_signup(text, text) from public, anon, authenticated;
grant execute on function public.begin_signup(text, text) to service_role;

create function private.users_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    delete from private.signup_tickets where email = new.email and created_at > now() - interval '1 minute';
    if not found then
      raise exception 'signup only through the game';
    end if;
    return new;
  end if;
  -- Adressen sind aus dem Namen berechnet und ändern sich nie
  if new.email is distinct from old.email
    or (coalesce(new.email_change, '') <> '' and new.email_change is distinct from old.email_change)
    or (coalesce(new.phone, '') <> '' and new.phone is distinct from old.phone)
    or (coalesce(new.phone_change, '') <> '' and new.phone_change is distinct from old.phone_change) then
    raise exception 'email and phone are fixed';
  end if;
  if new.raw_user_meta_data is distinct from old.raw_user_meta_data and pg_column_size(new.raw_user_meta_data) > 2000 then
    raise exception 'metadata too large';
  end if;
  return new;
end;
$$;
create trigger users_guard before insert or update on auth.users for each row execute function private.users_guard();

revoke execute on all functions in schema private from public, anon, authenticated;
