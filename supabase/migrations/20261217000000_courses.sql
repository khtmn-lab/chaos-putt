-- Geteilte Strecken aus dem Strecken-Editor.
-- Lesen darf jeder. Schreiben nur über die Funktionen unten: wer veröffentlicht, bekommt einen
-- geheimen Schlüssel (edit_key, bleibt im Browser des Erstellers) und kann damit ändern oder löschen.
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 32),
  author text not null check (char_length(author) between 1 and 16),
  holes smallint not null check (holes between 1 and 9),
  plays integer not null default 0,
  data jsonb not null check (pg_column_size(data) <= 150000),
  edit_key text not null check (char_length(edit_key) between 20 and 80)
);

create index if not exists courses_updated_idx on public.courses (updated_at desc);

alter table public.courses enable row level security;
create policy "courses are readable" on public.courses for select to anon, authenticated using (true);

-- Den Schlüssel darf niemand lesen
revoke all on public.courses from anon, authenticated;
grant select (id, created_at, updated_at, name, author, holes, plays, data) on public.courses to anon, authenticated;

create or replace function public.publish_course(p_name text, p_author text, p_data jsonb, p_key text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  insert into public.courses (name, author, holes, data, edit_key)
  values (p_name, p_author, jsonb_array_length(p_data -> 'holes'), p_data, p_key)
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
  update public.courses
  set name = p_name, author = p_author, data = p_data, holes = jsonb_array_length(p_data -> 'holes'), updated_at = now()
  where id = p_id and edit_key = p_key;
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
  delete from public.courses where id = p_id and edit_key = p_key;
  return found;
end;
$$;

create or replace function public.course_played(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.courses set plays = plays + 1 where id = p_id;
$$;

revoke execute on function public.publish_course(text, text, jsonb, text) from public;
revoke execute on function public.update_course(uuid, text, text, text, jsonb) from public;
revoke execute on function public.delete_course(uuid, text) from public;
revoke execute on function public.course_played(uuid) from public;
grant execute on function public.publish_course(text, text, jsonb, text) to anon, authenticated;
grant execute on function public.update_course(uuid, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.delete_course(uuid, text) to anon, authenticated;
grant execute on function public.course_played(uuid) to anon, authenticated;
