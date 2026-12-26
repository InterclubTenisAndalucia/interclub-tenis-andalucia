-- PROPUESTA PARA STAGING. No ejecutar automáticamente en producción.
-- Añade una condición obligatoria a INSERT. Las políticas permisivas existentes
-- siguen determinando qué filas son accesibles. Verificar los roles con pgTAP.
begin;
create policy club_players_insert_permission_gate
on public.club_players as restrictive
for insert to authenticated
with check (
  (select public.is_organizer())
  or exists (
    select 1 from public.club_members m
    where m.user_id = (select auth.uid())
      and m.club_id = club_players.club_id
      and m.role = 'captain'
      and m.is_active
      and m.can_add_players
  )
);
commit;
-- Reversión tras verificar dependencias:
-- drop policy club_players_insert_permission_gate on public.club_players;
