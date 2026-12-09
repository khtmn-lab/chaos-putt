-- Gespeicherte Runden (Endergebnis pro Spieler)
create table if not exists public.rounds (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  room_code text not null check (char_length(room_code) between 4 and 8),
  player_name text not null check (char_length(player_name) between 1 and 16),
  strokes smallint[] not null,
  total smallint not null
);

create index if not exists rounds_total_idx on public.rounds (total);

alter table public.rounds enable row level security;

-- Jeder mit dem öffentlichen Schlüssel darf Runden lesen und eintragen, aber nichts ändern oder löschen.
create policy "rounds are readable" on public.rounds for select to anon, authenticated using (true);
create policy "rounds can be inserted" on public.rounds for insert to anon, authenticated with check (true);
