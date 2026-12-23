-- Bestenliste für geteilte Strecken: bestes Ergebnis pro Bahn, sichtbar unter Freunden.
create table public.course_scores (
  course_id uuid not null references public.courses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Kennung der Bahn (src/editor/records.ts) → Schläge. Baut jemand die Bahn um, ändert sich ihre Kennung
  -- und die alten Ergebnisse zählen nicht mehr.
  best jsonb not null default '{}' check (jsonb_typeof(best) = 'object' and pg_column_size(best) <= 4000),
  updated_at timestamptz not null default now(),
  primary key (course_id, user_id)
);
create index course_scores_user_idx on public.course_scores (user_id);
alter table public.course_scores enable row level security;
-- Lesen und Schreiben nur über die Funktionen unten
revoke all on public.course_scores from public, anon, authenticated;

create function private.valid_course_best(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p is null or jsonb_typeof(p) <> 'object' then false
    else (select count(*) between 1 and 9 from jsonb_object_keys(p)) and not exists (
      select 1 from jsonb_each(p) e
      where e.key !~ '^[0-9a-f]{16}$'
        or case jsonb_typeof(e.value) when 'number' then not (e.value::numeric between 1 and 99 and e.value::numeric = trunc(e.value::numeric)) else true end
    )
  end;
$$;

-- Eigene Ergebnisse eintragen, pro Bahn bleibt das bessere
create function public.save_course_scores(p_course uuid, p_best jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.limit_user('course_scores', 600, interval '1 hour');
  if not private.valid_course_best(p_best) then
    raise exception 'invalid_scores';
  end if;
  insert into public.course_scores as s (course_id, user_id, best)
  select c.id, p.id, p_best from public.courses c, public.profiles p
  where c.id = p_course and p.id = auth.uid()
  on conflict (course_id, user_id) do update set
    best = (
      select jsonb_object_agg(e.key, e.strokes)
      from (
        select a.key, min(a.value::integer) as strokes
        from (
          select * from jsonb_each_text(excluded.best)
          union all
          -- Ergebnisse umgebauter Bahnen nicht endlos ansammeln
          select o.* from jsonb_each_text(s.best) o
          where excluded.best ? o.key or (select count(*) from jsonb_object_keys(s.best)) < 40
        ) a
        group by a.key
      ) e
    ),
    updated_at = now();
end;
$$;

-- Eigene Ergebnisse und die der Freunde auf einer geteilten Strecke
create function public.course_friend_scores(p_course uuid)
returns table (id uuid, name text, best jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name, s.best
  from public.course_scores s
  join public.profiles p on p.id = s.user_id
  where s.course_id = p_course
    and (
      p.id = auth.uid()
      or exists (
        select 1 from public.friendships f
        where (f.a = auth.uid() and f.b = p.id) or (f.b = auth.uid() and f.a = p.id)
      )
    )
  order by lower(p.name);
$$;

revoke execute on function private.valid_course_best(jsonb), public.save_course_scores(uuid, jsonb), public.course_friend_scores(uuid) from public, anon, authenticated;
grant execute on function public.save_course_scores(uuid, jsonb), public.course_friend_scores(uuid) to authenticated;

-- ---------- Backup ----------
-- Ergänzt die beiden Funktionen, statt sie zu ersetzen: so geht nichts verloren, was andere Migrationen dort eintragen.
do $patch$
declare
  def text;
  anchor text;
begin
  def := pg_get_functiondef('private.make_backup(text)'::regprocedure);
  anchor := '  union all select new_id, ''rounds'', ';
  if position(anchor in def) = 0 then
    raise exception 'make_backup has changed, add course_scores by hand';
  end if;
  execute replace(def, anchor, '  union all select new_id, ''course_scores'', to_jsonb(t) from public.course_scores t' || chr(10) || anchor);

  def := pg_get_functiondef('private.restore_backup(bigint, boolean, text)'::regprocedure);
  anchor := '  -- rounds_guard würde nach 1000 Zeilen abbrechen';
  if position(anchor in def) = 0 then
    raise exception 'restore_backup has changed, add course_scores by hand';
  end if;
  execute replace(def, anchor, $code$  insert into public.course_scores as s
  select t.* from private.backup_rows r, jsonb_populate_record(null::public.course_scores, r.data) t
  where r.backup_id = p_id and r.tbl = 'course_scores'
    and exists (select 1 from public.profiles p where p.id = t.user_id)
    and exists (select 1 from public.courses c where c.id = t.course_id)
  on conflict (course_id, user_id) do update set best = excluded.best, updated_at = excluded.updated_at
  where p_overwrite and s.best is distinct from excluded.best;
  get diagnostics n = row_count; tbl := 'course_scores'; restored := n; return next;

$code$ || anchor);
end;
$patch$;
