// Fictional identities and source records, local test databases only.
export const neighborhoodSourceSchema = `
create table public.goals(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),name text,status text,description text,updated_at timestamptz default now());
create table public.projects(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),name text,status text,description text,updated_at timestamptz default now());
create table public.role_models(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),name text,bio text,admiration_blurb text,updated_at timestamptz default now());
create table public.user_garden(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),plant_type text,growth_stage int);
create table public.plant_collection(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),plant_type text,harvested_at timestamptz default now());
do $$ declare t text; begin
 foreach t in array array['goals','projects','role_models','user_garden','plant_collection'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('create policy source_owner on public.%I for all to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id)',t);
  execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 end loop;
end $$;
`;
export const sources = {goal:"00000000-0000-4000-8000-000000000091",project:"00000000-0000-4000-8000-000000000092",role_model:"00000000-0000-4000-8000-000000000093",privateGoal:"00000000-0000-4000-8000-000000000094"};
export async function seedNeighborhoodSources(db,owner){
 await db.query("insert into public.goals(id,user_id,name,status,description) values($1,$2,'Learn a new language','active','PRIVATE: medical journal'),($3,$2,'A private family goal','active','PRIVATE: family details')",[sources.goal,owner,sources.privateGoal]);
 await db.query("insert into public.projects(id,user_id,name,status,description) values($1,$2,'My first recital','active','PRIVATE: project notes')",[sources.project,owner]);
 await db.query("insert into public.role_models(id,user_id,name,bio,admiration_blurb) values($1,$2,'My piano teacher','PRIVATE: biography','PRIVATE: reflection')",[sources.role_model,owner]);
 await db.query("insert into public.tasks(id,user_id,title,status,project_id) values(gen_random_uuid(),$1,'PRIVATE: completed rehearsal','done',$2),(gen_random_uuid(),$1,'PRIVATE: future rehearsal','todo',$2)",[owner,sources.project]);
 await db.query("insert into public.user_garden(user_id,plant_type,growth_stage) values($1,'sunflower',3)",[owner]);
 await db.query("insert into public.plant_collection(user_id,plant_type) values($1,'lily')",[owner]);
}
