-- Example table read and written by app/api/example/route.ts and its scenario.
create table public.example_notes (
  id bigint generated always as identity primary key,
  body text not null,
  created_at timestamptz not null default now()
);

alter table public.example_notes enable row level security;
