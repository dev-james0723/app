import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/** Original Habits numeric logs use status=done even before their target is met. */
export async function runHabitInputChecks({ admin, check, connection, command }) {
  const account = "00000000-0000-4000-8000-000000000098";
  const counter = randomUUID(), duration = randomUUID(), negative = randomUUID();
  await admin.query("insert into auth.users values($1)", [account]);
  await admin.query("insert into profiles(id) values($1)", [account]);
  for (const [id,type,target] of [[counter,"counter",3],[duration,"duration",120],[negative,"negative",null]]) {
    await admin.query("insert into habits(id,user_id,type,target_value,frequency,created_at,is_active) values($1,$2,$3,$4,'{\"kind\":\"daily\"}',now()-interval '30 days',true)",[id,account,type,target]);
  }
  const client = await connection(account);
  let save;
  const run = async (payload) => {
    const result = await command(client,payload,save?.world.revision ?? 0,randomUUID(),account);
    assert.equal(result.status,"ok"); save=result.save; return result;
  };
  const choose = async (source) => {
    await run({kind:"select",source_kind:"habit",source_id:source,title:"My chosen habit occurrence"});
    return save.intentions.find(i=>i.status==="active" && i.source_id===source);
  };
  const record = async (habit,day,value,status="done",id=randomUUID()) => {
    await admin.query("insert into habit_completions(id,user_id,habit_id,completion_date,status,value) values($1,$2,$3,$4,$5,$6)",[id,account,habit,day,status,value]); return id;
  };
  const receipt = async (source) => (await admin.query("select * from garden_source_receipts where user_id=$1 and source_id=$2",[account,source])).rows[0];
  const claim = (i) => run({kind:"claim",intention_id:i.id,intention_version:i.version});
  await run({kind:"read"}); await run({kind:"connections",modules:["habit"]});
  const counterStep=await choose(counter);
  let counterLog;
  await check("a counter log below its target is saved without a Garden completion receipt",async()=>{
    counterLog=await record(counter,counterStep.occurrence,1);
    assert.equal((await admin.query("select status from habit_completions where id=$1",[counterLog])).rows[0].status,"done");
    assert.equal(await receipt(counterLog),undefined);
    await assert.rejects(()=>claim(counterStep),/Save this action/);
  });
  await check("crossing the counter target with status still done creates exactly one eligible receipt",async()=>{
    await admin.query("update habit_completions set value=3 where id=$1",[counterLog]);
    assert.equal((await receipt(counterLog)).corrected,false);
    await claim(counterStep); assert.equal(save.grants.length,1);
    await admin.query("update habit_completions set value=8 where id=$1",[counterLog]);
    await claim(await choose(counter)); assert.equal(save.grants.length,1);
  });
  const durationStep=await choose(duration);
  let durationLog;
  await check("an early duration finish remains a partial log until its saved seconds reach the target",async()=>{
    durationLog=await record(duration,durationStep.occurrence,60);
    assert.equal(await receipt(durationLog),undefined); await assert.rejects(()=>claim(durationStep),/Save this action/);
    await admin.query("update habit_completions set value=120 where id=$1",[durationLog]);
    assert.equal((await receipt(durationLog)).corrected,false);
  });
  await check("reducing a previously successful numeric log corrects its unclaimed receipt",async()=>{
    await admin.query("update habit_completions set value=30 where id=$1",[durationLog]);
    assert.equal((await receipt(durationLog)).corrected,true); await assert.rejects(()=>claim(durationStep),/Save this action/);
    await admin.query("update habit_completions set value=120 where id=$1",[durationLog]);
    await claim(durationStep); assert.equal(save.grants.length,2);
  });
  await check("post-award numeric correction and re-completion preserve the object without another grant",async()=>{
    const grant=save.grants.find(g=>g.intention_id===durationStep.id);
    await run({kind:"build",grant_id:grant.id,recipe:"perch",slot:3,rotation:0});
    await admin.query("update habit_completions set value=0 where id=$1",[durationLog]);
    assert.equal((await receipt(durationLog)).corrected,true);
    await admin.query("update habit_completions set value=300 where id=$1",[durationLog]);
    await admin.query("update garden_grants set issued_at=now()-interval '10 days' where user_id=$1",[account]);
    await claim(await choose(duration)); assert.equal(save.grants.length,2); assert.equal(save.world.objects.length,5);
  });
  await check("negative habits use explicit done while skipped logs never count as completion",async()=>{
    const step=await choose(negative), log=await record(negative,step.occurrence,null,"skipped");
    assert.equal(await receipt(log),undefined); await assert.rejects(()=>claim(step),/Save this action/);
    await admin.query("update habit_completions set status='done' where id=$1",[log]);
    await claim(step); assert.equal(save.grants.length,3);
  });
}
