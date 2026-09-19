import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const require=createRequire(new URL('../../../app/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const checks=[],errors=[];const check=async(name,fn)=>{await fn();checks.push({name,passed:true});console.log('PASS',name);};
const output=fileURLToPath(new URL('.',import.meta.url)),url=new URL('index.html',import.meta.url).href;
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>errors.push(e.message));await page.goto(url);
 await check('all three generated concept plates load',async()=>{await page.waitForFunction(()=>[...document.images].length===3&&[...document.images].every(i=>i.complete&&i.naturalWidth>0));});
 await check('theme and size prices update consistently',async()=>{assert.match(await page.locator('#price').innerText(),/300/);await page.locator('#theme').selectOption('5');await page.locator('#size').selectOption('2');assert.match(await page.locator('#price').innerText(),/780/);await page.locator('#theme').selectOption('0');assert.match(await page.locator('#price').innerText(),/520/);});
 const state=()=>page.evaluate(()=>window.designState);
 await check('world grid can be shown and hidden',async()=>{await page.locator('#grid').click();assert.equal((await state()).grid,false);await page.locator('#grid').click();assert.equal((await state()).grid,true);});
 await check('fine nudge, rotation, placement and undo operate on the world draft',async()=>{
  await page.locator('[data-kind=table]').click();const x=(await state()).ghost.x;await page.locator('#world').press('ArrowRight');assert.equal((await state()).ghost.x,x+.25);await page.locator('#world').press('r');assert.equal((await state()).ghost.r,1);await page.locator('#place').click();assert.equal((await state()).items.length,3);await page.locator('#undo').click();assert.equal((await state()).items.length,2);
 });
 await check('collision blocks confirmation and cancel leaves the original layout intact',async()=>{
  await page.locator('[data-kind=lamp]').click();for(let i=0;i<6;i++)await page.locator('#world').press('ArrowLeft');for(let i=0;i<8;i++)await page.locator('#world').press('ArrowUp');assert.equal((await state()).valid,false);assert(await page.locator('#place').isDisabled());assert.match(await page.locator('#status').innerText(),/重疊/);await page.locator('#cancel').click();assert.equal((await state()).items.length,2);assert.equal((await state()).ghost,null);
 });
 await page.locator('[data-kind=table]').click();await page.locator('.play').screenshot({path:output+'prototype-desktop.png'});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});const phone=await context.newPage();phone.on('pageerror',e=>errors.push(e.message));await phone.goto(url);
 await check('phone layout fits and tap-to-place works',async()=>{
  assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await phone.locator('[data-kind=bench]').tap();const el=phone.locator('#world');await el.scrollIntoViewIfNeeded();const box=await el.boundingBox(),s=Math.min(box.width/23,box.height/16);await el.tap({position:{x:box.width/2-s,y:box.height*.22+13*s*.48}});assert.equal((await phone.evaluate(()=>window.designState)).valid,true);await phone.locator('#place').tap();assert.equal((await phone.evaluate(()=>window.designState)).items.length,3);await phone.locator('.play').screenshot({path:output+'prototype-phone.png'});
 });
 await check('prototype has no uncaught runtime errors',async()=>assert.deepEqual(errors,[]));
 await writeFile(output+'validation.json',JSON.stringify({state:'standalone design prototype only; no application or account writes',passed:true,checks},null,2));
}finally{await browser.close();}
