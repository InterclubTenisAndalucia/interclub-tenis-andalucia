begin;

-- Registra únicamente las fechas cuya publicación en Internet ha sido autorizada.
create table public.player_birth_date_publication (
  player_id uuid primary key references public.club_players(id) on delete cascade,
  authorized_birth_date date not null,
  recorded_at timestamptz not null default now()
);

alter table public.player_birth_date_publication enable row level security;
revoke all on public.player_birth_date_publication from public, anon, authenticated;

create function public.list_authorized_player_birth_dates()
returns table (player_id uuid, birth_date date)
language sql
stable
security definer
set search_path = ''
as $$
  select player.id, private_row.birth_date
  from public.player_birth_date_publication as approval
  join public.club_players as player on player.id = approval.player_id
  join public.clubs as club on club.id = player.club_id
  join public.club_player_private as private_row on private_row.player_id = player.id
  where player.is_active
    and club.is_active
    and private_row.birth_date = approval.authorized_birth_date;
$$;

revoke all on function public.list_authorized_player_birth_dates() from public;
grant execute on function public.list_authorized_player_birth_dates() to anon, authenticated;

commit;
