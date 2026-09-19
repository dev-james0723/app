-- LOCAL CANDIDATE: V2 variable islands and 60 furnishings. No saved rows are rewritten.
-- Catalog facts mirror src/lib/garden/neighborhood-{catalog,plots}.json; verified by DB tests.
do $$ declare c record; begin
 for c in select conname from pg_constraint where conrelid='public.garden_neighborhoods'::regclass and contype='c'
 and (pg_get_constraintdef(oid) like '%cardinality(plots)%' or pg_get_constraintdef(oid) like '%jsonb_array_length(items)%') loop
 execute format('alter table public.garden_neighborhoods drop constraint %I',c.conname);
 end loop;
end $$;
alter table public.garden_neighborhoods add constraint garden_plot_capacity check(cardinality(plots)<=12),
 add constraint garden_storage_capacity check(jsonb_array_length(items)<=240);
create function garden_private.plot_catalog() returns jsonb language sql immutable set search_path='' as $catalog$ select '{"terrace":{"price":60,"grid":4,"parent":null},"meadow":{"price":80,"grid":4,"parent":null},"orchard":{"price":100,"grid":4,"parent":null},"retreat":{"price":120,"grid":4,"parent":null},"tea-garden":{"price":180,"grid":6,"parent":"terrace"},"sunrise-estate":{"price":520,"grid":10,"parent":"tea-garden"},"wildwood":{"price":180,"grid":6,"parent":"meadow"},"cloud-estate":{"price":520,"grid":10,"parent":"wildwood"},"pine-grove":{"price":180,"grid":6,"parent":"orchard"},"forest-estate":{"price":520,"grid":10,"parent":"pine-grove"},"moon-garden":{"price":180,"grid":6,"parent":"retreat"},"moon-estate":{"price":520,"grid":10,"parent":"moon-garden"}}'::jsonb $catalog$;
create function garden_private.item_catalog() returns jsonb language sql immutable set search_path='' as $catalog$ select '{"flowerbed":{"price":20,"width":1,"depth":1},"lantern":{"price":25,"width":1,"depth":1},"bench":{"price":30,"width":1,"depth":1},"birdbath":{"price":40,"width":1,"depth":1},"tree":{"price":45,"width":1,"depth":1},"pergola":{"price":60,"width":1,"depth":1},"chair-1":{"price":24,"width":1,"depth":1},"chair-2":{"price":31,"width":1,"depth":1},"chair-3":{"price":38,"width":1,"depth":1},"table-1":{"price":35,"width":1,"depth":1},"table-2":{"price":42,"width":1,"depth":1},"table-3":{"price":49,"width":2,"depth":1},"stool-1":{"price":15,"width":1,"depth":1},"stool-2":{"price":22,"width":1,"depth":1},"stool-3":{"price":29,"width":1,"depth":1},"sofa-1":{"price":65,"width":2,"depth":1},"sofa-2":{"price":72,"width":2,"depth":1},"sofa-3":{"price":79,"width":2,"depth":1},"shelf-1":{"price":40,"width":1,"depth":1},"shelf-2":{"price":47,"width":1,"depth":1},"shelf-3":{"price":54,"width":1,"depth":1},"fountain-1":{"price":70,"width":1,"depth":1},"fountain-2":{"price":77,"width":1,"depth":1},"fountain-3":{"price":84,"width":1,"depth":1},"statue-1":{"price":35,"width":1,"depth":1},"statue-2":{"price":42,"width":1,"depth":1},"statue-3":{"price":49,"width":1,"depth":1},"pot-1":{"price":18,"width":1,"depth":1},"pot-2":{"price":25,"width":1,"depth":1},"pot-3":{"price":32,"width":1,"depth":1},"pine-1":{"price":45,"width":1,"depth":1},"pine-2":{"price":52,"width":1,"depth":1},"pine-3":{"price":59,"width":1,"depth":1},"mushroom-1":{"price":16,"width":1,"depth":1},"mushroom-2":{"price":23,"width":1,"depth":1},"mushroom-3":{"price":30,"width":1,"depth":1},"rock-1":{"price":12,"width":1,"depth":1},"rock-2":{"price":19,"width":1,"depth":1},"rock-3":{"price":26,"width":1,"depth":1},"rug-1":{"price":26,"width":2,"depth":2},"rug-2":{"price":33,"width":2,"depth":2},"rug-3":{"price":40,"width":2,"depth":2},"fence-1":{"price":20,"width":1,"depth":1},"fence-2":{"price":27,"width":1,"depth":1},"fence-3":{"price":34,"width":1,"depth":1},"sign-1":{"price":18,"width":1,"depth":1},"sign-2":{"price":25,"width":1,"depth":1},"sign-3":{"price":32,"width":1,"depth":1},"feeder-1":{"price":28,"width":1,"depth":1},"feeder-2":{"price":35,"width":1,"depth":1},"feeder-3":{"price":42,"width":1,"depth":1},"basket-1":{"price":22,"width":1,"depth":1},"basket-2":{"price":29,"width":1,"depth":1},"basket-3":{"price":36,"width":1,"depth":1},"gazebo-1":{"price":120,"width":2,"depth":2},"gazebo-2":{"price":127,"width":2,"depth":2},"gazebo-3":{"price":134,"width":2,"depth":2},"telescope-1":{"price":55,"width":1,"depth":1},"telescope-2":{"price":62,"width":1,"depth":1},"telescope-3":{"price":69,"width":1,"depth":1}}'::jsonb $catalog$;
create function garden_private.item_cells(kind text,plot text,slot integer,rotation integer) returns integer[]
language plpgsql immutable set search_path='' as $$
declare spec jsonb:=garden_private.item_catalog()->kind; g integer:=(garden_private.plot_catalog()->plot->>'grid')::int;
 w integer; d integer; swapped integer; cells integer[]:='{}'; x integer; y integer;
begin
 if spec is null or g is null or slot is null or slot<0 or rotation is null or rotation not between 0 and 3 then return null; end if;
 w:=(spec->>'width')::int;d:=(spec->>'depth')::int;
 if rotation%2=1 then swapped:=w;w:=d;d:=swapped; end if;
 if slot%g+w>g or slot/g+d>g then return null; end if;
 for y in 0..d-1 loop for x in 0..w-1 loop cells:=array_append(cells,slot+y*g+x);end loop;end loop;
 return cells;
end $$;
revoke all on function garden_private.plot_catalog(),garden_private.item_catalog(),garden_private.item_cells(text,text,integer,integer) from public,anon,authenticated;
create or replace function garden_private.neighborhood_dispatch(p_action text,p_command uuid,p_value jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); n public.garden_neighborhoods; prior public.garden_neighborhood_commands;
 request_hash text; target text; cost integer; parent_plot text; cells integer[]; result jsonb:='{}'; item jsonb; v_items jsonb; matched_item boolean:=false;
 invite public.garden_visit_invites; selection jsonb; selections jsonb; code text; new_id uuid;
begin
 if u is null then raise exception 'Sign in to your Garden'; end if;
 if p_value is null or jsonb_typeof(p_value)<>'object' or octet_length(p_value::text)>12000 then raise exception 'Invalid request'; end if;
 perform garden_private.neighborhood_initialize(u);
 if p_action='read' then return garden_private.neighborhood_snapshot(u); end if;
 if p_action='choices' then
  selections:='[]';
  for selection in select jsonb_build_object('kind','goal','id',id,'show_status',true) from public.goals where user_id=u order by updated_at desc limit 80 loop selections:=selections||jsonb_build_array(selection); end loop;
  for selection in select jsonb_build_object('kind','project','id',id,'show_status',true,'show_progress',true) from public.projects where user_id=u order by updated_at desc limit 80 loop selections:=selections||jsonb_build_array(selection); end loop;
  for selection in select jsonb_build_object('kind','role_model','id',id) from public.role_models where user_id=u order by updated_at desc limit 80 loop selections:=selections||jsonb_build_array(selection); end loop;
  return garden_private.neighborhood_share_cards(u,selections);
 end if;
 if p_command is null then raise exception 'A command ID is required'; end if;
 request_hash:=encode(sha256(convert_to(jsonb_build_object('action',p_action,'value',p_value)::text,'UTF8')),'hex');
 select * into prior from public.garden_neighborhood_commands where user_id=u and command_id=p_command;
 if found then
  if prior.request_hash<>request_hash then raise exception 'This command ID was already used'; end if;
  return jsonb_build_object('save',garden_private.neighborhood_snapshot(u),'result',prior.result);
 end if;
 select * into n from public.garden_neighborhoods where user_id=u for update;
 if p_action in ('buy_land','buy_item','place','resident','avatar') and (p_value->>'revision')::bigint is distinct from n.revision then
  raise exception 'Your garden changed. Refresh, then try again.';
 end if;
 target:=p_value->>'target';
 if p_action='buy_land' then
  cost:=(garden_private.plot_catalog()->target->>'price')::int;
  parent_plot:=garden_private.plot_catalog()->target->>'parent';
  if cost is null or target=any(n.plots) or (parent_plot is not null and not parent_plot=any(n.plots)) then raise exception 'This land is not available; buy its connecting island first'; end if;
  if n.balance<cost then raise exception 'Not enough Garden tokens'; end if;
  update public.garden_neighborhoods set plots=array_append(plots,target),balance=balance-cost,revision=revision+1 where user_id=u;
 elsif p_action='buy_item' then
  cost:=(garden_private.item_catalog()->target->>'price')::int;
  if cost is null then raise exception 'Unknown item'; end if;
  if jsonb_array_length(n.items)>=240 then raise exception 'Your storage is full'; end if;
  if n.balance<cost then raise exception 'Not enough Garden tokens'; end if;
  new_id:=gen_random_uuid(); result:=jsonb_build_object('item_id',new_id);
  update public.garden_neighborhoods set items=items||jsonb_build_array(jsonb_build_object('id',new_id,'kind',target,'plot',null,'slot',null,'rotation',0)),balance=balance-cost,revision=revision+1 where user_id=u;
 elsif p_action='place' then
  if (p_value->>'rotation')::int not between 0 and 3 or p_value->>'rotation' is null then raise exception 'Invalid rotation'; end if;
  select value into item from jsonb_array_elements(n.items) where value->>'id'=target;
  if item is null then raise exception 'Item not found'; end if;
  if p_value->>'plot' is not null then
   cells:=garden_private.item_cells(item->>'kind',p_value->>'plot',(p_value->>'slot')::int,(p_value->>'rotation')::int);
   if not (p_value->>'plot'=any(n.plots)) or cells is null then raise exception 'Choose an owned plot and an empty space that fits this item'; end if;
   if exists(select 1 from jsonb_array_elements(n.items) v where v->>'id'<>target and v->>'plot'=p_value->>'plot'
    and garden_private.item_cells(v->>'kind',v->>'plot',(v->>'slot')::int,(v->>'rotation')::int) && cells) then raise exception 'That space is already occupied'; end if;
  end if;
  v_items:='[]';
  for item in select value from jsonb_array_elements(n.items) loop
   if item->>'id'=target then
    matched_item:=true; item:=item||jsonb_build_object('plot',p_value->>'plot','slot',case when p_value->>'plot' is null then null else (p_value->>'slot')::int end,'rotation',(p_value->>'rotation')::int);
   end if;
   v_items:=v_items||jsonb_build_array(item);
  end loop;
  if not matched_item then raise exception 'Item not found'; end if;
  update public.garden_neighborhoods set items=v_items,revision=revision+1 where user_id=u;
 elsif p_action='resident' then
  cost:=case target when 'jun' then 0 when 'hana' then 80 when 'bo' then 120 end;
  if cost is null or target=any(n.residents) then raise exception 'Resident is already here or unavailable'; end if;
  if n.balance<cost then raise exception 'Not enough Garden tokens'; end if;
  update public.garden_neighborhoods set residents=array_append(residents,target),balance=balance-cost,revision=revision+1 where user_id=u;
 elsif p_action='avatar' then
  if length(btrim(p_value->>'name')) not between 1 and 40 or p_value->>'name' is null or not(p_value->>'palette'=any(array['sage','clay','indigo','rose'])) or p_value->>'palette' is null then raise exception 'Choose a name and colour'; end if;
  update public.garden_neighborhoods set avatar=jsonb_build_object('name',btrim(p_value->>'name'),'palette',p_value->>'palette'),revision=revision+1 where user_id=u;
 elsif p_action='invite' then
  code:=upper(regexp_replace(p_value->>'code','[[:space:]-]','','g'));
  if code is null or code !~ '^[0-9A-F]{20}$' then raise exception 'Invalid invitation code'; end if;
  if not coalesce((p_value->>'hours')::int=any(array[1,6,24]),false) or not coalesce((p_value->>'max_uses')::int=any(array[1,5,10]),false) then raise exception 'Choose invitation limits'; end if;
  if (select count(*) from public.garden_visit_invites where owner_id=u and created_at>now()-interval '24 hours')>=10 then raise exception 'Invitation limit reached. Try tomorrow.'; end if;
  selections:=coalesce(p_value->'shares','[]');
  if jsonb_typeof(selections)<>'array' or jsonb_array_length(selections)>12 then raise exception 'Choose up to twelve records'; end if;
  for selection in select value from jsonb_array_elements(selections) loop
   if selection - array['kind','id','show_status','show_progress'] <> '{}'::jsonb then raise exception 'Unknown shared fields'; end if;
   if not coalesce(selection->>'kind'=any(array['goal','project','role_model']),false) or jsonb_array_length(garden_private.neighborhood_share_cards(u,jsonb_build_array(selection)))<>1 then raise exception 'Shared record is unavailable'; end if;
  end loop;
  insert into public.garden_visit_invites(owner_id,code_hash,expires_at,max_uses,allow_avatar,shares)
   values(u,encode(sha256(convert_to(code,'UTF8')),'hex'),now()+make_interval(hours=>(p_value->>'hours')::int),(p_value->>'max_uses')::int,coalesce((p_value->>'allow_avatar')::boolean,false),selections) returning id into new_id;
  result:=jsonb_build_object('invite_id',new_id);
 elsif p_action='revoke' then
  update public.garden_visit_invites set revoked=true where id=target::uuid and owner_id=u;
  if not found then raise exception 'Invitation not found'; end if;
 elsif p_action='unshare' then
  update public.garden_visit_invites set shares='[]' where id=target::uuid and owner_id=u;
  if not found then raise exception 'Invitation not found'; end if;
 elsif p_action='kick' then
  update public.garden_visit_sessions s set kicked=true where s.id=target::uuid and exists(select 1 from public.garden_visit_invites i where i.id=s.invite_id and i.owner_id=u);
  if not found then raise exception 'Visitor not found'; end if;
 else raise exception 'Unknown Garden command';
 end if;
 if cost is not null then insert into public.garden_neighborhood_ledger(user_id,entry_key,amount,reason) values(u,'purchase:'||p_command::text,-cost,p_action||':'||target); end if;
 insert into public.garden_neighborhood_commands(user_id,command_id,request_hash,result) values(u,p_command,request_hash,result);
 return jsonb_build_object('save',garden_private.neighborhood_snapshot(u),'result',result);
end $$;
