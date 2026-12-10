create policy player_age_publication_captain_read
  on public.player_age_publication for select to authenticated
  using (exists (
    select 1
    from public.club_players as player
    join public.club_members as member on member.club_id = player.club_id
    where player.id = player_age_publication.player_id
      and member.user_id = (select auth.uid())
      and member.role = 'captain'
      and member.is_active
  ));

create policy player_age_publication_captain_insert
  on public.player_age_publication for insert to authenticated
  with check (exists (
    select 1
    from public.club_players as player
    join public.club_members as member on member.club_id = player.club_id
    where player.id = player_age_publication.player_id
      and member.user_id = (select auth.uid())
      and member.role = 'captain'
      and member.is_active
  ));

create policy player_age_publication_captain_delete
  on public.player_age_publication for delete to authenticated
  using (exists (
    select 1
    from public.club_players as player
    join public.club_members as member on member.club_id = player.club_id
    where player.id = player_age_publication.player_id
      and member.user_id = (select auth.uid())
      and member.role = 'captain'
      and member.is_active
  ));
