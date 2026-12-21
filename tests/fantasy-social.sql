-- Run against the installed API. Everything, including chat and read receipts, rolls back.
begin;
do $test$
declare u1 uuid; u2 uuid; l1 uuid; t1 uuid; foreign_lid uuid;
 data jsonb; page2 jsonb; id1 text; denied boolean; n integer;
begin
 select t.user_id,t.league_id,t.id into u1,l1,t1 from fantasy_private.teams t
 join auth.users u on u.id=t.user_id where u.email_confirmed_at is not null
 and not exists(select 1 from public.organizers o where o.user_id=t.user_id) limit 1;
 select t.user_id into u2 from fantasy_private.teams t join auth.users u on u.id=t.user_id
 where t.user_id<>u1 and u.email_confirmed_at is not null
 and not exists(select 1 from public.organizers o where o.user_id=t.user_id) limit 1;
 assert u1 is not null and u2 is not null, 'Two verified participants required';
 assert not has_function_privilege('anon','public.fantasy_social(text,jsonb)','EXECUTE');
 assert not has_table_privilege('authenticated','fantasy_private.chat_messages','SELECT');
 assert not has_table_privilege('authenticated','fantasy_private.notification_reads','UPDATE');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u1,'role','authenticated')::text,true);
 data:=public.fantasy_social('activity','{}');
 assert jsonb_array_length(data->'items')<=40,'Bounded activity';
 assert not (data::text ~ 'user_id|email|invite|my_bid|pending'),'No private fields';
 if data->>'next' is not null then
  page2:=public.fantasy_social('activity',jsonb_build_object('before',data->>'next'));
  assert not exists(select 1 from jsonb_array_elements(data->'items') a,jsonb_array_elements(page2->'items') b where a->>'id'=b->>'id'),'No duplicate pagination';
 end if;
 data:=public.fantasy_social('activity',jsonb_build_object('scope','mine'));
 assert not exists(select 1 from jsonb_array_elements(data->'items') x join fantasy_private.ledger l on l.id=(x->>'id')::bigint join fantasy_private.teams t on t.id=l.team_id where t.user_id<>u1),'Own movements only';
 select l.id into foreign_lid from fantasy_private.leagues l where not exists(select 1 from fantasy_private.teams t where t.league_id=l.id and t.user_id=u1) limit 1;
 if foreign_lid is not null then
  denied:=false;begin perform public.fantasy_social('activity',jsonb_build_object('scope','league','league_id',foreign_lid));exception when others then denied:=true;end;assert denied,'Foreign league blocked';
 end if;
 denied:=false;begin perform public.fantasy_social('chat_send',jsonb_build_object('league_id',l1,'body',repeat('x',501)));exception when others then denied:=true;end;assert denied,'Long messages blocked';
 denied:=false;begin perform public.fantasy_social('chat_send',jsonb_build_object('league_id',l1,'body','   '));exception when others then denied:=true;end;assert denied,'Empty messages blocked';
 id1:=public.fantasy_social('chat_send',jsonb_build_object('league_id',l1,'body','QA rollback <img src=x onerror=alert(1)>'))->>'id';
 assert id1 is not null,'Message saved';
 denied:=false;begin perform public.fantasy_social('chat_send',jsonb_build_object('league_id',l1,'body','Too soon'));exception when others then denied:=true;end;assert denied,'Rate limit';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u2,'role','authenticated')::text,true);
 data:=public.fantasy_social('chat','{}');
 assert exists(select 1 from jsonb_array_elements(data->'items') x where x->>'id'=id1),'Global cross-user chat';
 denied:=false;begin perform public.fantasy_social('chat_delete',jsonb_build_object('id',id1));exception when others then denied:=true;end;assert denied,'Other author cannot delete';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u1,'role','authenticated')::text,true);
 perform public.fantasy_social('chat_delete',jsonb_build_object('id',id1));
 data:=public.fantasy_social('chat','{}');
 assert exists(select 1 from jsonb_array_elements(data->'items') x where x->>'id'=id1 and x->>'body'='Mensaje eliminado'),'Author deletion';
 data:=public.fantasy_social('notifications','{}');
 assert not exists(select 1 from jsonb_array_elements(data->'items') x join fantasy_private.ledger l on l.id=(x->>'id')::bigint join fantasy_private.teams t on t.id=l.team_id where t.user_id<>u1),'Personal notifications isolation';
 perform public.fantasy_social('notifications_read',jsonb_build_object('through',data->>'through'));
 assert (public.fantasy_social('notification_count','{}')->>'unread')::integer=0,'Read receipt persisted';
 insert into fantasy_private.ledger(league_id,team_id,operation,amount) values(l1,t1,'recompensa diaria',50);
 perform public.fantasy_social('notifications_read',jsonb_build_object('through',data->>'through'));
 assert (public.fantasy_social('notification_count','{}')->>'unread')::integer=1,'New event not swallowed by stale read';
 perform set_config('request.jwt.claims','{}',true);
 denied:=false;begin perform fantasy_private.social_command('chat','{}');exception when others then denied:=true;end;assert denied,'Missing auth rejected';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u1,'is_anonymous',true)::text,true);
 denied:=false;begin perform fantasy_private.social_command('chat','{}');exception when others then denied:=true;end;assert denied,'Anonymous JWT rejected';
end $test$;
select 'PASS: access, global chat, ownership, validation, throttling, pagination, private notifications and read race' as result;
rollback;
