begin;

-- Registra qué jugadores tienen autorización para mostrar su edad.
create table public.player_age_publication (
  player_id uuid primary key references public.club_players(id) on delete cascade,
  recorded_at timestamptz not null default now()
);

alter table public.player_age_publication enable row level security;
revoke all on public.player_age_publication from public, anon, authenticated;
grant select, insert, delete on public.player_age_publication to authenticated;

create policy player_age_publication_organizer_read
  on public.player_age_publication for select to authenticated
  using ((select public.is_organizer()));

create policy player_age_publication_organizer_insert
  on public.player_age_publication for insert to authenticated
  with check ((select public.is_organizer()));

create policy player_age_publication_organizer_delete
  on public.player_age_publication for delete to authenticated
  using ((select public.is_organizer()));

create function public.list_authorized_player_ages()
returns table (player_id uuid, age integer)
language sql
stable
security definer
set search_path = ''
as $$
  select player.id,
         extract(year from pg_catalog.age(madrid.today, private_row.birth_date))::integer
  from public.player_age_publication as approval
  join public.club_players as player on player.id = approval.player_id
  join public.clubs as club on club.id = player.club_id
  join public.club_player_private as private_row on private_row.player_id = player.id
  cross join (select (now() at time zone 'Europe/Madrid')::date as today) as madrid
  where player.is_active
    and club.is_active
    and private_row.birth_date <= madrid.today;
$$;

revoke all on function public.list_authorized_player_ages() from public;
grant execute on function public.list_authorized_player_ages() to anon, authenticated;

commit;
