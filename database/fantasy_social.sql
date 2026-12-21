-- Additive social API. No changes to market, balances, lineups or scoring.
-- Tables remain private: all access goes through the checked command below.
create table if not exists fantasy_private.chat_messages (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 team_id uuid not null references fantasy_private.teams(id) on delete cascade,
 body text not null check (char_length(btrim(body)) between 1 and 500),
 created_at timestamptz not null default clock_timestamp(),
 deleted_at timestamptz
);
create index if not exists fantasy_chat_author_time on fantasy_private.chat_messages(user_id,created_at desc);
create index if not exists fantasy_chat_team on fantasy_private.chat_messages(team_id);
create table if not exists fantasy_private.notification_reads (
 user_id uuid primary key references auth.users(id) on delete cascade,
 ledger_id bigint not null default 0 check (ledger_id>=0)
);
alter table fantasy_private.chat_messages enable row level security;
alter table fantasy_private.notification_reads enable row level security;
revoke all on fantasy_private.chat_messages, fantasy_private.notification_reads from public, anon, authenticated;
revoke all on sequence fantasy_private.chat_messages_id_seq from public, anon, authenticated;
create index if not exists fantasy_ledger_team_cursor on fantasy_private.ledger(team_id,id desc);
create index if not exists fantasy_ledger_league_cursor on fantasy_private.ledger(league_id,id desc);

create or replace function fantasy_private.social_command(action text,payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=''
as $social$
declare
 uid uuid:=auth.uid(); lid uuid; tid uuid; body_text text; rows_json jsonb;
 before_id bigint:=nullif(payload->>'before','')::bigint;
 cursor_id bigint; seen_id bigint; unread_count integer; inserted_id bigint;
 scope_name text:=coalesce(payload->>'scope','global'); moderator boolean;
begin
 if uid is null or coalesce(auth.jwt()->>'is_anonymous','false')='true'
 or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null
 and (u.banned_until is null or u.banned_until<now())) then
  raise exception 'Accede con tu cuenta oficial confirmada';
 end if;
 if not exists(select 1 from fantasy_private.teams t where t.user_id=uid) then
  raise exception 'Crea o únete a una liga para participar';
 end if;
 if scope_name not in ('global','league','mine') then raise exception 'Filtro no válido'; end if;
 if scope_name='league' or action='chat_send' then
  lid:=(payload->>'league_id')::uuid;
  select t.id into tid from fantasy_private.teams t where t.league_id=lid and t.user_id=uid;
  if tid is null then raise exception 'No perteneces a esta liga'; end if;
 end if;
 moderator:=exists(select 1 from public.organizers o where o.user_id=uid);
 if action='chat_send' then
  body_text:=btrim(coalesce(payload->>'body',''));
  if char_length(body_text) not between 1 and 500 or body_text !~ '[^[:space:]]' then
   raise exception 'Escribe entre 1 y 500 caracteres';
  end if;
  -- Serialize by author, including across tabs/devices. Deleted messages also count.
  perform pg_advisory_xact_lock(hashtextextended('fantasy-chat:'||uid::text,0));
  if exists(select 1 from fantasy_private.chat_messages m where m.user_id=uid
   and m.created_at>clock_timestamp()-interval '5 seconds') then
   raise exception 'Espera cinco segundos antes de enviar otro mensaje';
  end if;
  insert into fantasy_private.chat_messages(user_id,team_id,body) values(uid,tid,body_text) returning id into inserted_id;
  return jsonb_build_object('id',inserted_id::text);
 elsif action='chat_delete' then
  update fantasy_private.chat_messages m set deleted_at=clock_timestamp(),body='Mensaje eliminado'
  where m.id=(payload->>'id')::bigint and (m.user_id=uid or moderator) and m.deleted_at is null;
  if not found then raise exception 'No puedes eliminar este mensaje'; end if;
  return jsonb_build_object('ok',true);
 elsif action='chat' then
  select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_id desc),'[]') into rows_json from (
   select m.id::text id,m.id sort_id,t.name author,m.body,m.created_at,
    m.deleted_at is not null deleted,(m.user_id=uid or moderator) can_delete
   from fantasy_private.chat_messages m join fantasy_private.teams t on t.id=m.team_id
   where before_id is null or m.id<before_id order by m.id desc limit 41
  ) x;
 elsif action='activity' then
  -- Explicit allowlist: never expose pending bids, invitation codes, user IDs or emails.
  select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_id desc),'[]') into rows_json from (
   select l.id::text id,l.id sort_id,t.name author,c.name player,l.operation,l.amount,l.created_at
   from fantasy_private.ledger l join fantasy_private.teams t on t.id=l.team_id
   left join fantasy_private.catalog c on c.id=l.player_id
   where (before_id is null or l.id<before_id)
   and l.operation in ('subasta','venta','compra por cláusula','venta por cláusula','subida de cláusula',
    'carta Intocable','plantilla inicial','plantilla inicial gratuita','recompensa diaria')
   and (scope_name='global' or (scope_name='league' and l.league_id=lid) or (scope_name='mine' and t.user_id=uid))
   order by l.id desc limit 41
  ) x;
 elsif action in ('notifications','notification_count','notifications_read') then
  select coalesce(max(l.id),0) into cursor_id from fantasy_private.ledger l
   join fantasy_private.teams t on t.id=l.team_id where t.user_id=uid;
  if action='notifications_read' then
   seen_id:=least(cursor_id,greatest(0,coalesce((payload->>'through')::bigint,0)));
   insert into fantasy_private.notification_reads(user_id,ledger_id) values(uid,seen_id)
   on conflict(user_id) do update set ledger_id=greatest(fantasy_private.notification_reads.ledger_id,excluded.ledger_id);
  end if;
  select coalesce((select r.ledger_id from fantasy_private.notification_reads r where r.user_id=uid),0) into seen_id;
  select count(*) into unread_count from (select l.id from fantasy_private.ledger l
   join fantasy_private.teams t on t.id=l.team_id where t.user_id=uid and l.id>seen_id limit 100) q;
  if action in ('notification_count','notifications_read') then
   return jsonb_build_object('unread',unread_count,'through',cursor_id::text);
  end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_id desc),'[]') into rows_json from (
   select l.id::text id,l.id sort_id,t.name author,c.name player,l.operation,l.amount,l.created_at,l.id>seen_id unread
   from fantasy_private.ledger l join fantasy_private.teams t on t.id=l.team_id
   left join fantasy_private.catalog c on c.id=l.player_id
   where t.user_id=uid and (before_id is null or l.id<before_id) order by l.id desc limit 41
  ) x;
 else raise exception 'Operación no disponible'; end if;
 return jsonb_build_object('items',coalesce((select jsonb_agg(v-'sort_id' order by ord)
  from jsonb_array_elements(rows_json) with ordinality q(v,ord) where ord<=40),'[]'),
  'next',case when jsonb_array_length(rows_json)>40 then rows_json->39->>'id' else null end,
  'unread',unread_count,'through',cursor_id::text);
end $social$;
revoke all on function fantasy_private.social_command(text,jsonb) from public,anon;
grant usage on schema fantasy_private to authenticated;
grant execute on function fantasy_private.social_command(text,jsonb) to authenticated;
create or replace function public.fantasy_social(action text,payload jsonb default '{}')
returns jsonb language sql security invoker set search_path=''
as $public$ select fantasy_private.social_command(action,payload) $public$;
revoke all on function public.fantasy_social(text,jsonb) from public,anon;
grant execute on function public.fantasy_social(text,jsonb) to authenticated;
notify pgrst,'reload schema';
