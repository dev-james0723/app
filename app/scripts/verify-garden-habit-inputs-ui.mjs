import assert from "node:assert/strict";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { base, createPondFixture } from "./garden-pond-fixture.mjs";

const out="../artifacts/garden-v3/habit-inputs/browser";
await mkdir(out,{recursive:true});
const fixture=await createPondFixture(out), checks=[];
const counter="00000000-0000-4000-8000-000000000082", duration="00000000-0000-4000-8000-000000000084";
async function check(name,run){await run();checks.push({name,passed:true});console.log(`PASS ${name}`);}
async function enter(page){
 await page.locator("[data-garden-enter]").click();
 await page.getByRole("button",{name:"Enter living pond",exact:true}).click();
 const panel=page.locator("[data-pond-panel]");await panel.getByText("Saved to your account",{exact:true}).waitFor();return panel;
}
async function choose(panel,source){
 await panel.getByRole("button",{name:"My next step",exact:true}).click();
 await panel.getByLabel("Choose a source",{exact:true}).selectOption("habit");
 await panel.getByLabel("Your action",{exact:true}).selectOption(source);
 await panel.getByRole("button",{name:"Choose this step",exact:true}).click();
 await panel.locator(`[data-intention]`).waitFor();
}
let page;
try{
 await fixture.seedHabitInputs();
 const view=await fixture.open({width:1366,height:900},{reduced:true,deviceTimezone:"Pacific/Honolulu",allowHabitWrites:true});
 page=view.page;const timerTrace=[];
 page.on("request",r=>{if(/timer|auth/.test(r.url()))timerTrace.push({url:r.url(),method:r.method()});});
 page.on("response",r=>{if(/timer|auth/.test(r.url()))timerTrace.push({url:r.url(),status:r.status()});});
 let panel=await enter(page);
 await panel.getByRole("button",{name:"My next step",exact:true}).click();
 await panel.getByText("Connected life modules",{exact:true}).click();
 await panel.getByRole("checkbox",{name:"Habits",exact:true}).click();
 await panel.getByRole("checkbox",{name:"Habits",checked:true,exact:true}).waitFor();
 await panel.getByText("Saved to your account",{exact:true}).waitFor();
 await choose(panel,counter);
 await page.goto(`${base}/en/habits`);
 const card=id=>page.getByTestId("habits-today-view").locator(`[data-testid="habit-card"][data-habit-id="${id}"]`);
 async function saveCount(value){
  const response=page.waitForResponse(r=>r.url().includes("/rest/v1/habit_completions")&&r.request().method()==="POST");
  await card(counter).getByRole("spinbutton").fill(String(value));await card(counter).getByRole("button",{name:"Save",exact:true}).click();assert((await response).ok());
 }
 await check("the original counter UI saves a below-target value as progress without Garden evidence",async()=>{
  await saveCount(1);await card(counter).locator('[data-habit-progress="saved"]').waitFor();
  const state=await fixture.habitInputState();assert.equal(Number(state.logs.find(l=>l.habit_id===counter).value),1);assert.equal(state.receipts.length,0);
  await card(counter).scrollIntoViewIfNeeded();await page.screenshot({path:`${out}/counter-partial.png`});
 });
 await check("the original counter UI reaches its target and creates one Garden opportunity",async()=>{
  await saveCount(3);await card(counter).locator('[data-habit-progress="reached"]').waitFor();
  await page.goto(`${base}/en/garden`);panel=await enter(page);
  await panel.getByRole("button",{name:"My next step",exact:true}).click();
  await panel.locator("[data-intention]").getByRole("button",{name:"Check my saved action",exact:true}).click();
  await panel.locator("[data-intention]").waitFor({state:"detached"});
  assert.equal((await fixture.pondStepState()).grants.length,1);
  await choose(panel,duration);
 });
 await page.goto(`${base}/en/habits`);
 const timer=page.getByTestId("active-habit-timer");
 async function start(){
  const response=page.waitForResponse(r=>r.url().includes("/rest/v1/timer_sessions")&&r.request().method()==="POST");
  await card(duration).getByRole("button",{name:"Start 2 min",exact:true}).click();assert((await response).ok());await timer.waitFor();
 }
 const finishResponse=()=>page.waitForResponse(r=>r.url().endsWith("/rpc/habit_timer_finish"));
 await check("a source-save failure keeps the original active timer visible for retry",async()=>{
  await start();await fixture.elapseHabitTimer(65);
  await page.screenshot({path:`${out}/timer-started.png`});
  view.fail();let response;
  try { [response]=await Promise.all([finishResponse(),timer.getByRole("button",{name:"Complete",exact:true}).click()]); }
  finally { await writeFile(`${out}/timer-trace.json`,JSON.stringify({requests:timerTrace,errors:view.errors,body:await page.locator("body").innerText()},null,2)); }
  assert.equal(response.status(),503);
  await page.getByText("Could not confirm the saved timer. Retry, or reload to check the saved result.",{exact:true}).waitFor();
  assert(await timer.isVisible());const state=await fixture.habitInputState();assert.equal(state.timers[0].status,"running");assert(!state.logs.some(l=>l.habit_id===duration));
  await page.screenshot({path:`${out}/timer-retry.png`});view.recover();
 });
 await check("a lost committed response can retry the same timer without doubling its saved time",async()=>{
  view.loseNextResponse();const failed=page.waitForEvent("requestfailed",{predicate:r=>r.url().endsWith("/rpc/habit_timer_finish")});
  await Promise.all([failed,timer.getByRole("button",{name:"Complete",exact:true}).click()]);
  const before=await fixture.habitInputState(), value=Number(before.logs.find(l=>l.habit_id===duration).value);
  assert(value>=65 && value<120);assert.equal(before.timers[0].status,"completed");
  const response=finishResponse();await timer.getByRole("button",{name:"Complete",exact:true}).click();assert((await response).ok());
  await timer.waitFor({state:"detached"});await card(duration).locator('[data-habit-progress="saved"]').waitFor();
  const after=await fixture.habitInputState();assert.equal(Number(after.logs.find(l=>l.habit_id===duration).value),value);assert.equal(after.receipts.length,1);
  await page.reload();await card(duration).locator('[data-habit-progress="saved"]').waitFor();assert.equal(await timer.count(),0);
  await card(duration).scrollIntoViewIfNeeded();await page.screenshot({path:`${out}/duration-partial.png`});
 });
 await check("a second original timer adds time to reach the duration target",async()=>{
  await start();await fixture.elapseHabitTimer(65);
  const response=finishResponse();await timer.getByRole("button",{name:"Complete",exact:true}).click();assert((await response).ok());
  await timer.waitFor({state:"detached"});await card(duration).locator('[data-habit-progress="reached"]').waitFor();
  const state=await fixture.habitInputState();assert(Number(state.logs.find(l=>l.habit_id===duration).value)>=130);assert.equal(state.receipts.length,2);
  await card(duration).scrollIntoViewIfNeeded();await page.screenshot({path:`${out}/duration-target.png`});
 });
 await check("the saved duration occurrence builds one permanent pond object",async()=>{
  await page.goto(`${base}/en/garden`);panel=await enter(page);await panel.getByRole("button",{name:"My next step",exact:true}).click();
  await panel.locator("[data-intention]").getByRole("button",{name:"Check my saved action",exact:true}).click();await panel.locator("[data-intention]").waitFor({state:"detached"});
  const before=await fixture.pondStepState();assert.equal(before.grants.length,2);
  const intention=before.intentions.find(i=>i.source_id===duration),grant=before.grants.find(g=>g.intention_id===intention.id);
  await panel.getByRole("button",{name:"Arrange",exact:true}).click();
  await panel.getByLabel("Build from a life opportunity",{exact:true}).selectOption(grant.id);
  await panel.getByLabel("Choose what to build",{exact:true}).selectOption("perch");
  await panel.getByText("Choose a position with buttons",{exact:true}).click();
  await panel.getByRole("button",{name:"Position 4, water",exact:true}).click();await panel.getByRole("button",{name:"Place here",exact:true}).click();
  await panel.getByRole("button",{name:"Position 4, Quiet perch",exact:true}).waitFor();
  assert.equal((await fixture.pondStepState()).objects.length,5);await page.screenshot({path:`${out}/timer-pond-object.png`});
 });
 await check("a mobile calendar reads the saved duration and earned object without replaying its timer",async()=>{
  const mobile=await fixture.open({width:390,height:844},{touch:true,reduced:true,deviceTimezone:"Pacific/Honolulu",allowHabitWrites:true});
  await mobile.page.goto(`${base}/en/habits`);const mobileCard=mobile.page.getByTestId("habits-today-view").locator(`[data-testid="habit-card"][data-habit-id="${duration}"]`);await mobileCard.locator('[data-habit-progress="reached"]').waitFor();
  assert.equal(await mobile.page.getByTestId("active-habit-timer").count(),0);
  await mobileCard.scrollIntoViewIfNeeded();await mobile.page.screenshot({path:`${out}/mobile-duration.png`});
  assert.equal((await fixture.pondStepState()).objects.length,5);assert.deepEqual(mobile.errors,[]);
 });
 await check("the original Routine timer saves its own steps without creating Habit Garden evidence",async()=>{
  await page.goto(`${base}/en/habits`);
  const response=page.waitForResponse(r=>r.url().includes("/rest/v1/timer_sessions")&&r.request().method()==="POST");
  await page.getByTestId("habits-today-view").locator('[data-routine-id="00000000-0000-4000-8000-000000000085"]').getByRole("button",{name:"Start",exact:true}).click();assert((await response).ok());
  await page.getByRole("dialog").waitFor();await page.keyboard.press("Escape");await page.getByRole("dialog").waitFor({state:"detached"});
  await timer.waitFor();const saved=finishResponse();await timer.getByRole("button",{name:"Complete",exact:true}).click();assert((await saved).ok());await timer.waitFor({state:"detached"});
  const state=await fixture.habitInputState();assert.equal(state.routines.length,1);assert.equal(state.routines[0].completed_step_ids.length,2);assert.equal(state.receipts.length,2);assert.equal((await fixture.pondStepState()).grants.length,2);
 });
 assert.deepEqual(view.errors,[]);assert.deepEqual(view.rendererErrors,[]);
 const files=["src/app/[locale]/(protected)/habits/page.tsx","src/components/habits/HabitCard.tsx","src/components/habits/ActiveTimerPill.tsx","src/lib/repositories/habits.ts","src/hooks/use-habits.ts","src/lib/habits/completion-success.ts","supabase/migrations/20260908162400_habit_timer_completion.sql","supabase/migrations/20260908162634_garden_living_pond.sql","scripts/garden-pond-fixture.mjs","scripts/habit-timer-test-schema.mjs","scripts/verify-garden-habit-inputs-ui.mjs"];
 const sources=Object.fromEntries(await Promise.all(files.map(async f=>[f,createHash("sha256").update(await readFile(f)).digest("hex")])));
 await writeFile(`${out}/validation.json`,JSON.stringify({state:"original Habits UI/repository with intercepted PostgREST and isolated SQL; timer clocks accelerated only in test fixtures; no production auth or physical devices",verifiedAt:new Date().toISOString(),checks,sources},null,2));
}catch(error){if(page){await page.screenshot({path:`${out}/failure.png`}).catch(()=>{});await writeFile(`${out}/failure-body.txt`,await page.locator("body").innerText().catch(()=>"Unavailable"));}throw error;}
finally{await fixture.close();}
