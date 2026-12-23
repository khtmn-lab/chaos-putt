-- Rekorde nachspielen: Freunde sehen in der Bestenliste nur Ergebnisse, die der Server nachgerechnet hat.
-- Die Edge Function „referee“ rechnet, hier liegen nur Aufzeichnungen und geprüfte Ergebnisse.
create table private.checked_scores (
  user_id uuid not null references public.profiles (id) on delete cascade,
  course text not null check (char_length(course) <= 64),
  hole smallint not null check (hole between 0 and 17),
  strokes smallint not null check (strokes between 1 and 99),
  checked_at timestamptz not null default now(),
  primary key (user_id, course, hole)
);

-- Aufzeichnungen, solange an ihnen gerechnet wird
create table private.replays (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  course text not null check (char_length(course) <= 64),
  hole smallint not null check (hole between 0 and 17),
  strokes smallint not null check (strokes between 1 and 10),
  tape jsonb not null check (pg_column_size(tape) < 300000),
  progress jsonb,
  steps integer not null default 0,
  created_at timestamptz not null default now()
);
create index replays_user_idx on private.replays (user_id, created_at);
alter table private.checked_scores enable row level security;
alter table private.replays enable row level security;
revoke all on private.checked_scores, private.replays from public, anon, authenticated;

-- ---------- Nur für die Edge Function ----------
create function public.replay_start(p_user uuid, p_course text, p_hole integer, p_strokes integer, p_tape jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not private.allow('replay:' || p_user, 200, interval '1 hour') then
    raise exception 'rate_limit' using errcode = 'P0001';
  end if;
  delete from private.replays where created_at < now() - interval '1 day';
  -- höchstens drei gleichzeitig
  delete from private.replays where id in (select r.id from private.replays r where r.user_id = p_user order by r.created_at desc offset 2);
  insert into private.replays (user_id, course, hole, strokes, tape) values (p_user, p_course, p_hole, p_strokes, p_tape) returning id into new_id;
  return new_id;
end;
$$;

-- Nächsten Abschnitt holen. Wer hier zu oft vorbeikommt, dessen Aufzeichnung bringt die Function zum Absturz
create function public.replay_next(p_user uuid, p_id uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  update private.replays r set steps = r.steps + 1
  where r.id = p_id and r.user_id = p_user and r.steps < 80
  returning jsonb_build_object('course', r.course, 'hole', r.hole, 'strokes', r.strokes, 'tape', r.tape, 'progress', r.progress);
$$;

create function public.replay_save(p_id uuid, p_progress jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.replays set progress = p_progress where id = p_id;
$$;

create function public.replay_done(p_id uuid, p_ok boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r private.replays;
begin
  delete from private.replays where id = p_id returning * into r;
  if r.id is null or not p_ok then
    return;
  end if;
  insert into private.checked_scores as c (user_id, course, hole, strokes) values (r.user_id, r.course, r.hole, r.strokes)
  on conflict (user_id, course, hole) do update set strokes = excluded.strokes, checked_at = now() where excluded.strokes < c.strokes;
end;
$$;

revoke execute on function public.replay_start(uuid, text, integer, integer, jsonb), public.replay_next(uuid, uuid), public.replay_save(uuid, jsonb), public.replay_done(uuid, boolean) from public, anon, authenticated;
grant execute on function public.replay_start(uuid, text, integer, integer, jsonb), public.replay_next(uuid, uuid), public.replay_save(uuid, jsonb), public.replay_done(uuid, boolean) to service_role;

-- Was es bisher gibt, gilt als geprüft
insert into private.checked_scores (user_id, course, hole, strokes)
select s.user_id, s.course, s.i - 1, s.v::text::integer
from (
  select g.user_id, c.key as course, e.i, e.v
  from public.progress g, jsonb_each(g.data -> 'cp-campaigns') c, jsonb_array_elements(c.value -> 'best') with ordinality e (v, i)
  where jsonb_typeof(g.data -> 'cp-campaigns') = 'object' and jsonb_typeof(c.value -> 'best') = 'array'
  union all
  select g.user_id, c.key, e.i, e.v
  from public.progress g, jsonb_each(g.data -> 'cp-best') c, jsonb_array_elements(c.value) with ordinality e (v, i)
  where jsonb_typeof(g.data -> 'cp-best') = 'object' and jsonb_typeof(c.value) = 'array'
) s
where jsonb_typeof(s.v) = 'number' and s.v::text ~ '^[0-9]{1,2}$' and s.v::text::integer > 0 and s.i <= 18 and char_length(s.course) <= 64
on conflict do nothing;

-- ---------- Bestenliste ----------
-- Eigene Ergebnisse unverändert, die der Freunde nur geprüft. 10 Schläge gibt es immer, dafür braucht es keine Prüfung.
-- open = eigene Löcher, die noch nicht geprüft sind
drop function public.friend_scores(text);
create function public.friend_scores(p_course text)
returns table (id uuid, name text, best jsonb, total jsonb, open jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name,
    case when p.id = auth.uid() then raw.best else h.best end,
    -- eine Runde kann nicht besser sein als alle besten Löcher zusammen
    case when p.id = auth.uid() or (h.complete and jsonb_typeof(raw.total) = 'number' and (raw.total)::text::numeric >= h.sum) then raw.total end,
    case when p.id = auth.uid() then h.open end
  from public.profiles p
  left join public.progress g on g.user_id = p.id
  cross join lateral (
    select coalesce(g.data -> 'cp-campaigns' -> p_course -> 'best', g.data -> 'cp-best' -> p_course) as best,
      g.data -> 'cp-campaigns' -> p_course -> 'total' as total
  ) raw
  cross join lateral (
    select jsonb_agg(x.v order by x.i) as best, bool_and(x.v is not null) as complete, sum(x.v) as sum,
      coalesce(jsonb_agg(x.i - 1 order by x.i) filter (where x.claimed < coalesce(x.v, 99)), '[]') as open
    from (
      select e.i, n.claimed, least(c.strokes, case when n.claimed >= 10 then n.claimed end) as v
      from jsonb_array_elements(case when jsonb_typeof(raw.best) = 'array' then raw.best else '[]' end) with ordinality e (j, i)
      cross join lateral (select case when jsonb_typeof(e.j) = 'number' then (e.j)::text::numeric end as claimed) n
      left join private.checked_scores c on c.user_id = p.id and c.course = p_course and c.hole = e.i - 1
    ) x
  ) h
  where p.id = auth.uid()
    or exists (
      select 1 from public.friendships f
      where (f.a = auth.uid() and f.b = p.id) or (f.b = auth.uid() and f.a = p.id)
    )
  order by lower(p.name);
$$;
revoke execute on function public.friend_scores(text) from public, anon, authenticated;
grant execute on function public.friend_scores(text) to authenticated;

-- ---------- Backup ----------
do $patch$
declare
  def text;
  anchor text;
begin
  def := pg_get_functiondef('private.make_backup(text)'::regprocedure);
  anchor := '  union all select new_id, ''rounds'', ';
  if position(anchor in def) = 0 then
    raise exception 'make_backup has changed, add checked_scores by hand';
  end if;
  execute replace(def, anchor, '  union all select new_id, ''checked_scores'', to_jsonb(t) from private.checked_scores t' || chr(10) || anchor);

  def := pg_get_functiondef('private.restore_backup(bigint, boolean, text)'::regprocedure);
  anchor := E'  if only_user is not null then\n    return;';
  if position(anchor in def) = 0 then
    raise exception 'restore_backup has changed, add checked_scores by hand';
  end if;
  execute replace(def, anchor, $code$  insert into private.checked_scores
  select t.* from private.backup_rows r, jsonb_populate_record(null::private.checked_scores, r.data) t
  where r.backup_id = p_id and r.tbl = 'checked_scores' and (only_user is null or t.user_id = only_user)
    and exists (select 1 from public.profiles p where p.id = t.user_id)
  on conflict do nothing;
  get diagnostics n = row_count; tbl := 'checked_scores'; restored := n; return next;

$code$ || anchor);
end;
$patch$;
