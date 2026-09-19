import assert from "node:assert/strict";
import {mkdtemp,readFile,mkdir,writeFile} from "node:fs/promises";
import {randomUUID,createHash} from "node:crypto";
import {neighborhoodSourceSchema,seedNeighborhoodSources,sources} from "./garden-neighborhood-test-schema.mjs";
const {default:EmbeddedPostgres}=await import(process.env.GARDEN_NATIVE_PG??"/private/tmp/garden-postgres-verify/node_modules/embedded-postgres/dist/index.js");
const directory=await mkdtemp("/private/tmp/garden-neighborhood-pg-");const clients=[],checks=[],log=[];
const cluster=new EmbeddedPostgres({databaseDir:directory,port:55439,user:"postgres",password:randomUUID(),authMethod:"scram-sha-256",persistent:true,createPostgresUser:false,initdbFlags:["--locale=C","--encoding=UTF8"],postgresFlags:["-h","127.0.0.1","-k",directory],onLog:m=>log.push(m),onError:m=>log.push(String(m))});
const A="00000000-0000-4000-8000-000000000071",B="00000000-0000-4000-8000-000000000072",C="00000000-0000-4000-8000-000000000073",D="00000000-0000-4000-8000-000000000074";
async function connection(user,role="authenticated"){const c=cluster.getPgClient();clients.push(c);await c.connect();await c.query("set statement_timeout='10s'");if(user){await c.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await c.query(`set role ${role}`);}return c;}
async function rpc(c,action,value={},id=randomUUID()){return (await c.query("select public.garden_neighborhood($1,$2,$3::jsonb) v",[action,id,JSON.stringify(value)])).rows[0].v;}
async function visit(c,action,value){return (await c.query("select public.garden_visit($1,$2::jsonb) v",[action,JSON.stringify(value)])).rows[0].v;}
const read=c=>rpc(c,"read");const code=()=>randomUUID().replaceAll("-","").slice(0,20).toUpperCase();
const invite=(c,overrides={})=>{const value={code:code(),hours:1,max_uses:5,allow_avatar:false,shares:[],...overrides};return rpc(c,"invite",value).then(r=>({...r,code:value.code}));};
async function check(name,run){await run();checks.push({name,passed:true});console.log(`PASS ${name}`);}
let failure;
try{
 await cluster.initialise();await cluster.start();const admin=await connection();
 await admin.query(`create role anon nologin;create role authenticated nologin;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth,public to anon,authenticated;
 create table profiles(id uuid primary key references auth.users(id),timezone text default 'UTC',focus_mode boolean default false);
 create table notification_preferences(user_id uuid primary key references auth.users(id),daily_summary boolean);
 create table tasks(id uuid primary key,user_id uuid references auth.users(id),title text,status text,completed_at timestamptz,created_at timestamptz default now(),updated_at timestamptz default now(),project_id uuid,source text);
 create table habits(id uuid primary key,user_id uuid references auth.users(id),archived_at timestamptz,frequency jsonb,created_at timestamptz,is_active boolean);
 create table habit_completions(id uuid primary key,user_id uuid references auth.users(id),habit_id uuid references habits(id) on delete cascade,completion_date date,status text);
 create table grateful_things(id uuid primary key,user_id uuid references auth.users(id),content text,entry_date date);`);
 for(const id of [A,B,C,D]){await admin.query("insert into auth.users values($1)",[id]);await admin.query("insert into profiles(id) values($1)",[id]);await admin.query("insert into notification_preferences values($1,true)",[id]);}
 const migrations=["20260908061801_garden_adventure_world.sql","20260908162500_task_lineage.sql","20260908162634_garden_living_pond.sql","20260908172055_garden_pond_buddy.sql","20260909025956_garden_neighborhood.sql"];
 await admin.query(neighborhoodSourceSchema);await seedNeighborhoodSources(admin,A);
 for(const file of migrations)await admin.query(await readFile(`supabase/migrations/${file}`,"utf8"));
 const a=await connection(A),a2=await connection(A),b=await connection(B),c=await connection(C),d=await connection(D),anon=await connection(D,"anon");let save;
 await check("anonymous and unauthenticated calls are rejected",async()=>{await assert.rejects(()=>read(anon),/permission denied/);await assert.rejects(()=>visit(anon,"enter",{code:code()}),/permission denied/);const noUser=await connection();await noUser.query("set role authenticated");await assert.rejects(()=>read(noUser),/Sign in/);});
 await check("concurrent initialization credits one welcome and isolates accounts",async()=>{const r=await Promise.all([read(a),read(a2)]);assert(r.every(v=>v.estate.balance===120));assert.equal((await admin.query("select count(*)::int n from garden_neighborhood_ledger where user_id=$1",[A])).rows[0].n,1);save=await read(a);assert.equal((await read(b)).estate.balance,120);assert.equal((await b.query("select * from garden_neighborhoods where user_id=$1",[A])).rows.length,0);});
 await check("direct balance writes and private source helpers are inaccessible",async()=>{await assert.rejects(()=>a.query("update garden_neighborhoods set balance=99999"),/permission denied/);await assert.rejects(()=>b.query("select garden_private.neighborhood_snapshot($1)",[A]),/permission denied/);await assert.rejects(()=>a.query("select * from garden_visit_invites"),/permission denied/);});
 await check("server prices ignore client price fields and retry is exactly once",async()=>{const id=randomUUID(),value={target:"terrace",revision:save.estate.revision,cost:-5000,balance:90000};const results=await Promise.all([rpc(a,"buy_land",value,id),rpc(a2,"buy_land",value,id)]);assert(results.every(r=>r.save.estate.balance===60));save=await read(a);assert.deepEqual(save.estate.plots,["terrace"]);await assert.rejects(()=>rpc(a,"buy_land",{...value,target:"meadow"},id),/already used/);});
 await check("unowned land, insufficient funds and stale revisions do not mutate balances",async()=>{await assert.rejects(()=>rpc(a,"buy_land",{target:"orchard",revision:save.estate.revision}),/not available/);await assert.rejects(()=>rpc(a,"buy_land",{target:"meadow",revision:save.estate.revision}),/Not enough/);await assert.rejects(()=>rpc(a,"buy_item",{target:"bench",revision:0}),/changed/);assert.equal((await read(a)).estate.balance,60);});
 let item;
 await check("competing purchases cannot overspend or lose a revision",async()=>{const rev=save.estate.revision;const results=await Promise.allSettled([rpc(a,"buy_item",{target:"tree",revision:rev}),rpc(a2,"buy_item",{target:"tree",revision:rev})]);assert.equal(results.filter(r=>r.status==="fulfilled").length,1);save=await read(a);assert.equal(save.estate.balance,15);assert.equal(save.estate.items.length,1);item=save.estate.items[0].id;});
 await check("placement requires owned land and valid slots; storage does not charge",async()=>{await assert.rejects(()=>rpc(a,"place",{target:item,plot:"meadow",slot:0,rotation:0,revision:save.estate.revision}),/owned plot/);await assert.rejects(()=>rpc(a,"place",{target:item,plot:"terrace",slot:-1,rotation:0,revision:save.estate.revision}),/owned plot/);await assert.rejects(()=>rpc(a,"place",{target:item,plot:"terrace",slot:0,rotation:8,revision:save.estate.revision}),/rotation/);save=(await rpc(a,"place",{target:item,plot:"terrace",slot:5,rotation:1,revision:save.estate.revision})).save;assert.equal(save.estate.items[0].slot,5);save=(await rpc(a,"place",{target:item,plot:null,rotation:0,revision:save.estate.revision})).save;assert.equal(save.estate.items[0].slot,null);assert.equal(save.estate.balance,15);});
 await check("a life-linked pond grant earns 20 tokens once and survives repeated reads",async()=>{const task=randomUUID();await admin.query("insert into tasks(id,user_id,title,status) values($1,$2,'Intentional step','todo')",[task,A]);const pond=async(value,revision=0)=>(await a.query("select public.garden_pond_command($1,$2,$3::jsonb) v",[randomUUID(),revision,JSON.stringify({...value,account:A})])).rows[0].v;let p=(await pond({kind:"read"})).save;p=(await pond({kind:"connections",modules:["task"]},p.world.revision)).save;p=(await pond({kind:"select",source_kind:"task",source_id:task,title:"A real life step"},p.world.revision)).save;await admin.query("update tasks set status='done',completed_at=now() where id=$1",[task]);const intention=p.intentions.find(i=>i.status==="active");await pond({kind:"claim",intention_id:intention.id},p.world.revision);const both=await Promise.all([read(a),read(a2)]);assert(both.every(r=>r.estate.balance===35));save=await read(a);assert.equal(save.ledger.filter(e=>e.reason==="life_step").length,1);});
 await check("each daily expedition grants 5 once; historical backfill is bounded",async()=>{await admin.query("insert into garden_adventure_events(user_id,day,action) values($1,current_date,'deliver')",[A]);assert.equal((await read(a)).estate.balance,40);assert.equal((await read(a)).estate.balance,40);await admin.query("insert into garden_adventure_events(user_id,day,action,created_at) values($1,current_date-90,'deliver',now()-interval '90 days')",[A]);save=await read(a);assert.equal(save.estate.balance,40);});
 await check("two items cannot occupy one slot; invalid item identity cannot change another account",async()=>{save=(await rpc(a,"buy_item",{target:"flowerbed",revision:save.estate.revision})).save;const second=save.estate.items[1].id;save=(await rpc(a,"place",{target:item,plot:"terrace",slot:6,rotation:1,revision:save.estate.revision})).save;await assert.rejects(()=>rpc(a,"place",{target:second,plot:"terrace",slot:6,rotation:0,revision:save.estate.revision}),/occupied/);await assert.rejects(()=>rpc(b,"place",{target:item,plot:null,rotation:0,revision:0}),/Item not found/);});
 await check("sharing choices are account-owned and omit private source bodies",async()=>{const rows=await rpc(a,"choices");assert.equal(rows.length,4);assert.equal(rows.find(r=>r.kind==="project").progress,50);assert(!JSON.stringify(rows).includes("PRIVATE"));assert.deepEqual(await rpc(b,"choices"),[]);});
 await check("share payload rejects unowned IDs, broad flags and unknown fields",async()=>{await assert.rejects(()=>invite(b,{shares:[{kind:"goal",id:sources.goal}]}),/unavailable/);await assert.rejects(()=>invite(a,{shares:[{kind:"goal",id:sources.goal,description:true}]}),/Unknown shared fields/);await assert.rejects(()=>invite(a,{shares:[{kind:"journal",id:sources.goal}]}),/unavailable/);await assert.rejects(()=>invite(a,{hours:720}),/limits/);});
 let invitation,guest;
 await check("explicit selected cards share only requested fields, with opt-in presence",async()=>{invitation=await invite(a,{allow_avatar:true,shares:[{kind:"goal",id:sources.goal},{kind:"project",id:sources.project,show_progress:true},{kind:"role_model",id:sources.role_model}]});guest=await visit(b,"enter",{code:invitation.code,show_avatar:true});assert.equal(guest.cards.length,3);assert.equal(guest.cards[0].status,null);assert.equal(guest.cards[1].progress,50);assert(!JSON.stringify(guest).includes("PRIVATE"));assert(!JSON.stringify(guest).includes("A private family goal"));assert(!("balance" in guest.estate));assert(!("revision" in guest.estate));assert(!JSON.stringify(await read(a)).includes(invitation.code));assert.equal((await read(a)).visitors.length,1);});
 await check("visitors cannot read owner source rows or replay another guest's session",async()=>{assert.equal((await b.query("select * from goals where user_id=$1",[A])).rows.length,0);const result=await visit(c,"read",{session_id:guest.session_id});assert.match(result.error,/ended/);assert.equal((await read(a)).estate.balance,20);});
 await check("same guest re-entry reuses the session without consuming another use",async()=>{const again=await visit(b,"enter",{code:invitation.code,show_avatar:true});assert.equal(again.session_id,guest.session_id);const row=(await read(a)).invites.find(i=>i.id===invitation.result.invite_id);assert.equal(row.uses,1);});
 await check("source updates are current and deleted selections disappear",async()=>{await admin.query("update goals set name='Learn Korean',status='completed' where id=$1",[sources.goal]);const current=await visit(b,"read",{session_id:guest.session_id});assert.equal(current.cards[0].title,"Learn Korean");assert.equal(current.cards[0].status,null);await admin.query("delete from role_models where id=$1",[sources.role_model]);assert.equal((await visit(b,"read",{session_id:guest.session_id})).cards.length,2);});
 await check("wave is rate-limited and requires both host and guest presence consent",async()=>{await visit(b,"wave",{session_id:guest.session_id});const first=(await read(a)).visitors[0].wave_at;assert(first);await visit(b,"wave",{session_id:guest.session_id});assert.equal((await read(a)).visitors[0].wave_at,first);await visit(b,"leave",{session_id:guest.session_id});assert.equal((await read(a)).visitors.length,0);});
 await check("unshare removes content from existing sessions; revoke ends every read",async()=>{await rpc(a,"unshare",{target:invitation.result.invite_id});assert.deepEqual((await visit(b,"read",{session_id:guest.session_id})).cards,[]);await rpc(a,"revoke",{target:invitation.result.invite_id});assert.match((await visit(b,"read",{session_id:guest.session_id})).error,/ended/);assert.match((await visit(b,"enter",{code:invitation.code})).error,/unavailable/);});
 await check("concurrent last-use entry admits exactly one new guest",async()=>{const i=await invite(a,{max_uses:1});const results=await Promise.all([visit(b,"enter",{code:i.code}),visit(c,"enter",{code:i.code})]);assert.equal(results.filter(r=>r.session_id).length,1);assert.equal((await read(a)).invites.find(v=>v.id===i.result.invite_id).uses,1);});
 await check("kick blocks a session and code reuse by that guest",async()=>{const i=await invite(a,{allow_avatar:true});const v=await visit(c,"enter",{code:i.code,show_avatar:true});await rpc(a,"kick",{target:v.session_id});assert.match((await visit(c,"read",{session_id:v.session_id})).error,/ended/);assert.match((await visit(c,"enter",{code:i.code})).error,/unavailable/);await assert.rejects(()=>rpc(b,"revoke",{target:i.result.invite_id}),/not found/);});
 await check("expiry is checked on entry and every session read",async()=>{const i=await invite(a);const v=await visit(d,"enter",{code:i.code});await admin.query("update garden_visit_invites set expires_at=now()-interval '1 second' where id=$1",[i.result.invite_id]);assert.match((await visit(d,"read",{session_id:v.session_id})).error,/ended/);assert.match((await visit(d,"enter",{code:i.code})).error,/unavailable/);});
 await check("five failed codes persist a per-account 15-minute throttle",async()=>{await admin.query("delete from garden_visit_attempts where user_id=$1",[D]);for(let n=0;n<5;n++)assert.match((await visit(d,"enter",{code:code()})).error,/unavailable/);const valid=await invite(a);assert.match((await visit(d,"enter",{code:valid.code})).error,/Too many/);assert((await visit(b,"enter",{code:valid.code})).session_id);await admin.query("update garden_visit_attempts set window_start=now()-interval '16 minutes' where user_id=$1",[D]);assert((await visit(d,"enter",{code:valid.code})).session_id);});
 await check("invitation daily limit is enforced across parallel requests",async()=>{const results=await Promise.allSettled(Array.from({length:12},(_,i)=>invite(i%2?a:a2)));const count=(await admin.query("select count(*)::int n from garden_visit_invites where owner_id=$1",[A])).rows[0].n;assert.equal(count,10);assert(results.some(r=>r.status==="rejected"));});
 await check("all public RPCs keep invoker wrappers and fixed search paths",async()=>{const rows=(await admin.query("select proname,prosecdef,proconfig from pg_proc join pg_namespace n on n.oid=pronamespace where n.nspname='public' and proname in ('garden_neighborhood','garden_visit')")).rows;assert.equal(rows.length,2);assert(rows.every(r=>!r.prosecdef&&r.proconfig.some(c=>c.startsWith('search_path='))));});
 const legacy=await read(a);
 const upgrade="20260912160000_garden_neighborhood_expansion.sql";
 await admin.query(await readFile(`supabase/migrations/${upgrade}`,"utf8"));migrations.push(upgrade);
 await check("V2 migration preserves all legacy balances, plots, items and avatars",async()=>{assert.deepEqual((await read(a)).estate,legacy.estate);});
 const catalog=JSON.parse(await readFile("src/lib/garden/neighborhood-catalog.json","utf8"));
 const plots=JSON.parse(await readFile("src/lib/garden/neighborhood-plots.json","utf8"));
 await check("all 60 client catalog prices and footprints and 12 plot definitions match SQL",async()=>{
  const row=(await admin.query("select garden_private.item_catalog() items,garden_private.plot_catalog() plots")).rows[0];
  assert.equal(catalog.length,60);assert.equal(new Set(catalog.map(p=>p.id)).size,60);
  assert.deepEqual(row.items,Object.fromEntries(catalog.map(p=>[p.id,{price:p.price,width:p.width,depth:p.depth}])));
  assert.deepEqual(row.plots,Object.fromEntries(plots.map(p=>[p.id,{price:p.price,grid:p.grid,parent:p.parent}])));
 });
 await admin.query("update garden_neighborhoods set balance=20000 where user_id=$1",[D]);
 const commandD=async(action,value,id)=>rpc(d,action,{...value,revision:(await read(d)).estate.revision},id);
 await check("each branch requires its own connecting island, independent of purchase count",async()=>{
  await assert.rejects(()=>commandD("buy_land",{target:"sunrise-estate"}),/connecting/);
  await commandD("buy_land",{target:"retreat"});
  await assert.rejects(()=>commandD("buy_land",{target:"tea-garden"}),/connecting/);
  for(const p of plots)if(p.id!=="retreat")await commandD("buy_land",{target:p.id});
  const estate=(await read(d)).estate;assert.equal(estate.plots.length,12);assert.equal(estate.balance,20000-plots.reduce((a,p)=>a+p.price,0));
 });
 await check("all 60 objects are actually purchasable and charge their listed price",async()=>{
  const before=(await read(d)).estate.balance;
  for(const item of catalog)await commandD("buy_item",{target:item.id});
  const estate=(await read(d)).estate;assert.equal(estate.items.length,60);assert.equal(estate.balance,before-catalog.reduce((a,p)=>a+p.price,0));
  await assert.rejects(()=>commandD("buy_item",{target:"invented-free-item"}),/Unknown/);
 });
 const find=async kind=>(await read(d)).estate.items.find(i=>i.kind===kind).id;
 await check("36 and 100 cell grids enforce per-island bounds",async()=>{
  const target=await find("lantern");await commandD("place",{target,plot:"tea-garden",slot:35,rotation:0});
  await assert.rejects(()=>commandD("place",{target,plot:"tea-garden",slot:36,rotation:0}),/fits/);
  await commandD("place",{target,plot:"sunrise-estate",slot:99,rotation:0});
  await assert.rejects(()=>commandD("place",{target,plot:"terrace",slot:16,rotation:0}),/fits/);
 });
 await check("multi-cell items rotate, cannot overlap and cannot wrap around edges",async()=>{
  const target=await find("sofa-1"),gazebo=await find("gazebo-1"),chair=await find("chair-1");
  await assert.rejects(()=>commandD("place",{target,plot:"sunrise-estate",slot:9,rotation:0}),/fits/);
  await commandD("place",{target,plot:"sunrise-estate",slot:9,rotation:1});
  await assert.rejects(()=>commandD("place",{target:chair,plot:"sunrise-estate",slot:19,rotation:0}),/occupied/);
  await commandD("place",{target:gazebo,plot:"sunrise-estate",slot:77,rotation:0});
  for(const slot of [77,78,87,88])await assert.rejects(()=>commandD("place",{target:chair,plot:"sunrise-estate",slot,rotation:0}),/occupied/);
  await commandD("place",{target:gazebo,plot:null,rotation:0});await commandD("place",{target:chair,plot:"sunrise-estate",slot:88,rotation:0});
 });
 await check("V2 simultaneous retried purchase debits once and stale revisions cannot mutate",async()=>{
  const before=(await read(d)).estate,id=randomUUID(),value={target:"table-1",revision:before.revision};
  const d2=await connection(D);const saves=await Promise.all([rpc(d,"buy_item",value,id),rpc(d2,"buy_item",value,id)]);
  assert.equal(saves[0].result.item_id,saves[1].result.item_id);assert.equal((await read(d)).estate.balance,before.balance-35);
  await assert.rejects(()=>rpc(d,"buy_item",value),/changed/);
 });
 await check("exhaustive SQL footprints never escape any supported grid",async()=>{
  for(const p of plots.filter((p,i,a)=>a.findIndex(q=>q.grid===p.grid)===i))for(const item of catalog.filter((p,i,a)=>a.findIndex(q=>q.width===p.width&&q.depth===p.depth)===i))for(const rotation of [0,1,2,3]){
   const rows=(await admin.query("select i,garden_private.item_cells($1,$2,i,$3) cells from generate_series(-1,$4::int) i",[item.id,p.id,rotation,p.grid*p.grid])).rows;
   for(const row of rows){const w=rotation%2?item.depth:item.width,h=rotation%2?item.width:item.depth;const valid=row.i>=0&&row.i%p.grid+w<=p.grid&&Math.floor(row.i/p.grid)+h<=p.grid;assert.equal(!!row.cells,valid);if(valid)assert.equal(row.cells.length,w*h);}
  }
 });
 await mkdir("../artifacts/garden-neighborhood-v2",{recursive:true});await writeFile("../artifacts/garden-neighborhood-v2/database.json",JSON.stringify({state:"local native PostgreSQL, synthetic accounts",checks,migrations:await Promise.all(migrations.map(async file=>({file,sha256:createHash("sha256").update(await readFile(`supabase/migrations/${file}`)).digest("hex")}))),directory},null,2));
}catch(e){failure=e;console.error(e.message);}finally{await Promise.allSettled(clients.map(c=>c.end()));await cluster.stop().catch(()=>{});}
if(failure)throw failure;
console.log(`${checks.length} native database checks passed.`);
