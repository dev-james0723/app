import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {createNeighborhoodFixture,accounts,base} from './garden-neighborhood-fixture.mjs';
const output='../artifacts/garden-neighborhood-v2/browser';await mkdir(output,{recursive:true});
const fixture=await createNeighborhoodFixture(output),checks=[],opened=[];
const check=async(name,fn)=>{await fn();checks.push({name,passed:true});console.log(`PASS ${name}`);};
const open=async(...args)=>{const o=await fixture.open(...args);opened.push(o);return o;};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const poll=async(fn,label,timeout=30000)=>{const end=Date.now()+timeout;while(Date.now()<end){if(await fn())return;await delay(200);}assert.fail(label);};
const read=()=>fixture.asUser(accounts.A,async()=>(await fixture.db.query("select public.garden_neighborhood('read') v")).rows[0].v);
const rpc=async(action,value)=>{const revision=(await read()).estate.revision;return fixture.asUser(accounts.A,async()=>(await fixture.db.query("select public.garden_neighborhood($1,$2,$3::jsonb) v",[action,randomUUID(),JSON.stringify({...value,revision})])).rows[0].v);};
const diag=page=>page.locator('[data-testid="garden-canvas"] canvas').evaluate(el=>JSON.parse(el.dataset.gardenDiagnostics));
const enter=async page=>{await page.locator('[data-garden-enter]:enabled').click();await page.locator('[data-garden-controls]').focus();};
const neighborhood=async page=>{await page.getByRole('button',{name:'Neighbourhood & store',exact:true}).click();return page.getByRole('dialog',{name:'Room to grow',exact:true});};
let owner,dialog,failed;
try{
 owner=await open({width:1440,height:1000},{deferNavigation:true});
 owner.page.on('response',r=>{if(r.status()>=400)console.log('HTTP',r.status(),r.url());});
 owner.page.on('pageerror',e=>console.log('PAGEERROR',e.message));
 owner.page.on('console',m=>{if(m.type()==='error')console.log('BROWSER',m.text());});
 await check('Settings shows five loaded pet portraits at the top and choosing one enables visibility',async()=>{
  await owner.page.goto(`${base}/en/settings`);const section=owner.page.locator('#garden-pets');await section.getByRole('heading',{name:'My Garden · pets & companions'}).waitFor();
  assert.equal(await section.locator('article').count(),5);
  await poll(()=>section.locator('img').evaluateAll(images=>images.length===5&&images.every(i=>i.complete&&i.naturalWidth>0)),'pet portraits failed');
  // Begin with a hidden pet to prove selecting a card restores visibility.
  await owner.page.evaluate(()=>{const key='mblos:garden-presentation:v1:00000000-0000-4000-8000-000000000071';{const p=JSON.parse(localStorage.getItem(key)||'{}');p.buddyVisible=false;localStorage.setItem(key,JSON.stringify(p));window.dispatchEvent(new Event('mblos:garden-presentation-changed'));}});
  await section.locator('article').filter({hasText:'Nimbus'}).getByRole('button',{name:'Bring along',exact:true}).click();
  await section.locator('article').filter({hasText:'Nimbus'}).getByRole('button',{name:'✓ Your companion',exact:true}).waitFor();
  await owner.page.screenshot({path:`${output}/settings-pets.png`});
 });
 await check('Settings selection loads a visible 3D companion in Garden and survives reload',async()=>{
  await owner.page.getByRole('link',{name:'Visit Garden with your companion →'}).click();await enter(owner.page);
  await poll(async()=>{const d=await diag(owner.page);return d.companion.visible&&d.companion.personal&&d.companion.loaded;},'selected pet did not appear');
  await owner.page.reload();await enter(owner.page);await poll(async()=>{const d=await diag(owner.page);return d.companion.visible&&d.companion.loaded;},'pet did not persist');
  await owner.page.screenshot({path:`${output}/pet-in-garden.png`});
 });
 await check('Twelve island offers expose three real sizes and branch requirements',async()=>{
  dialog=await neighborhood(owner.page);await dialog.getByText('120 Garden tokens',{exact:true}).waitFor();
  assert.equal(await dialog.locator('article').count(),12);assert.equal(await dialog.getByText('Large · close to your main island',{exact:false}).count(),4);
  await dialog.locator('article').filter({hasText:'Sunrise terrace'}).getByRole('button',{name:'60 tokens · buy island',exact:true}).click();await poll(async()=>(await read()).estate.plots.includes('terrace'),'land not saved');
  await owner.page.screenshot({path:`${output}/island-sizes.png`});
 });
 await check('Store has 60 actual products, bilingual search, category filters and real purchases',async()=>{
  await dialog.getByRole('button',{name:'Store & arrange',exact:true}).click();assert.equal(await dialog.locator('[data-product]').count(),60);
  await dialog.getByLabel('Search furnishings',{exact:true}).fill('餐');assert.equal(await dialog.locator('[data-product]').count(),6);
  await dialog.getByLabel('Search furnishings',{exact:true}).fill('');await dialog.getByLabel('Collection',{exact:true}).selectOption('furniture');assert.equal(await dialog.locator('[data-product]').count(),16);
  await dialog.locator('[data-product="table-1"]').getByRole('button').click();await poll(async()=>(await read()).estate.items.some(i=>i.kind==='table-1'),'table not bought');
  await dialog.getByLabel('Item to arrange',{exact:true}).selectOption({label:'1. Round tea table · in storage'});
  await dialog.getByRole('button',{name:'Space 1',exact:true}).click();await poll(async()=>(await read()).estate.items[0].slot===0,'table placement missing');
 });
 await check('Large island supports 100 cells and rotated furniture reserves its full footprint',async()=>{
  // Funds are synthetic test setup; all subsequent purchases and placements use real SQL commands.
  await fixture.admin(db=>db.query('update garden_neighborhoods set balance=10000 where user_id=$1',[accounts.A]));
  await rpc('buy_land',{target:'tea-garden'});await rpc('buy_land',{target:'sunrise-estate'});await rpc('buy_item',{target:'sofa-1'});
  await owner.page.reload();await enter(owner.page);dialog=await neighborhood(owner.page);await dialog.getByRole('button',{name:'Store & arrange',exact:true}).click();
  await dialog.getByLabel('Item to arrange',{exact:true}).selectOption({label:'2. Garden daybed · in storage'});await dialog.getByLabel('Island to arrange',{exact:true}).selectOption('sunrise-estate');
  assert.equal(await dialog.getByRole('button',{name:/^Space /}).count(),100);assert(await dialog.getByRole('button',{name:'Space 10',exact:true}).isDisabled());
  await dialog.getByLabel('Rotation',{exact:true}).selectOption('1');await dialog.getByRole('button',{name:'Space 10',exact:true}).click();await poll(async()=>(await read()).estate.items.find(i=>i.kind==='sofa-1').slot===9,'rotated sofa not saved');
  assert.equal(await dialog.locator('[data-occupied="true"]').count(),2);
  await dialog.getByLabel('Item to arrange',{exact:true}).selectOption({label:'1. Round tea table · placed'});await dialog.getByLabel('Island to arrange',{exact:true}).selectOption('sunrise-estate');
  assert(await dialog.getByRole('button',{name:'Space 20 · Garden daybed',exact:true}).isDisabled());
  await owner.page.screenshot({path:`${output}/large-island-grid.png`});
 });
 await check('All sixty furniture models render together without shader or geometry errors',async()=>{
  const catalog=JSON.parse(await readFile('src/lib/garden/neighborhood-catalog.json','utf8')),plots=JSON.parse(await readFile('src/lib/garden/neighborhood-plots.json','utf8'));
  for(const p of plots)if(!(await read()).estate.plots.includes(p.id))await rpc('buy_land',{target:p.id});
  const items=catalog.map((p,i)=>({id:randomUUID(),kind:p.id,plot:['sunrise-estate','cloud-estate','forest-estate'][Math.floor(i/20)],slot:Math.floor((i%20)/5)*20+(i%5)*2,rotation:0}));
  await fixture.admin(db=>db.query('update garden_neighborhoods set items=$2::jsonb,revision=revision+1 where user_id=$1',[accounts.A,JSON.stringify(items)]));
  await owner.page.reload();await enter(owner.page);await delay(2000);const d=await diag(owner.page);assert(d.calls<350);assert(d.triangles<850000);await writeFile(`${output}/performance.json`,JSON.stringify(d,null,2));
  await owner.page.screenshot({path:`${output}/twelve-islands.png`});
  dialog=await neighborhood(owner.page);await dialog.locator('article').filter({has:owner.page.getByRole('heading',{name:'Sunrise Estate',exact:true})}).getByRole('button',{name:'Walk here',exact:true}).click();
  await poll(async()=>{const p=(await diag(owner.page)).player;return Math.hypot(p.x-69,p.z)<1;},'could not walk to furnished large island',60000);
  await owner.page.getByRole('button',{name:'Hide interface',exact:true}).click();await delay(700);await owner.page.screenshot({path:`${output}/large-island-world.png`});

 });
 await check('Traditional Chinese phone settings and 100-cell grid fit without page overflow',async()=>{
  const phone=await open({width:390,height:844},{locale:'zh-TW',touch:true,reduced:true,deferNavigation:true});
  await phone.page.goto(`${base}/zh-hk/settings`);await phone.page.locator('#garden-pets article').first().waitFor();await phone.page.locator('#garden-pets').scrollIntoViewIfNeeded();await phone.page.screenshot({path:`${output}/settings-phone.png`});
  await phone.page.goto(`${base}/zh-hk/garden`);await enter(phone.page);await phone.page.getByRole('button',{name:'鄰里與商店',exact:true}).click();const d=phone.page.getByRole('dialog',{name:'讓生活，長成一片風景',exact:true});await d.getByRole('button',{name:'商店與佈置',exact:true}).click();
  await d.getByLabel('佈置物件',{exact:true}).selectOption({index:1});await d.getByLabel('佈置島嶼',{exact:true}).selectOption('sunrise-estate');
  await d.getByLabel('可捲動島嶼格板',{exact:true}).scrollIntoViewIfNeeded();const fit=await d.evaluate(el=>({w:el.clientWidth,s:el.scrollWidth}));assert(fit.s<=fit.w+2);
  const grid=d.getByLabel('可捲動島嶼格板',{exact:true});assert(await grid.evaluate(el=>el.scrollWidth>el.clientWidth));await grid.evaluate(el=>el.scrollLeft=el.scrollWidth);await phone.page.screenshot({path:`${output}/grid-phone.png`});
 });
 await check('No unhandled browser errors or renderer failures',async()=>{for(const o of opened){assert.deepEqual(o.errors,[]);assert.deepEqual(o.rendererErrors,[]);}});
}catch(e){failed=e;console.error(e.stack);console.error(JSON.stringify(opened.map(o=>({errors:o.errors,rendererErrors:o.rendererErrors}))));if(owner){await owner.page.screenshot({path:`${output}/failure.png`}).catch(()=>{});await writeFile(`${output}/failure.txt`,await owner.page.locator('body').innerText().catch(()=>''));}}
finally{await writeFile(`${output}/checks.json`,JSON.stringify({state:'local optimized build and PostgreSQL fixture; synthetic accounts',passed:!failed,checks},null,2));await fixture.close();}
if(failed)throw failed;
