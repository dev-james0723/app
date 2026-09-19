import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { createNeighborhoodFixture, accounts } from './garden-neighborhood-fixture.mjs';
const fixture = await createNeighborhoodFixture('../artifacts/garden-neighborhood/browser');
const checks=[];
try {
 const {page,errors,rendererErrors} = await fixture.open({width:1440,height:1000});
 const read = () => fixture.asUser(accounts.A, async ()=>(await fixture.db.query("select public.garden_neighborhood('read') v")).rows[0].v);
 await page.locator('[data-garden-enter]:enabled').click();
 await page.getByRole('button',{name:'Neighbourhood & store',exact:true}).click();
 let dialog=page.getByRole('dialog',{name:'Room to grow',exact:true});
 await dialog.getByRole('button',{name:'Neighbours',exact:true}).click();
 await dialog.getByRole('button',{name:'80 tokens · prepare a welcome',exact:true}).click();
 await dialog.getByText('40 Garden tokens',{exact:true}).waitFor();
 assert.deepEqual((await read()).estate.residents,['jun','hana']);
 assert(await dialog.getByRole('button',{name:'120 tokens · prepare a welcome',exact:true}).isDisabled());
 checks.push('Hana joins once for the server price, and the unaffordable neighbour is disabled');
 await dialog.getByLabel('Garden name',{exact:true}).fill('Jamie');
 await dialog.getByLabel(/^Outfit colour/).selectOption('indigo');
 await dialog.getByRole('button',{name:'Save appearance',exact:true}).click();
 await dialog.getByRole('status').filter({hasText:'Saved to your garden.'}).waitFor({timeout:20_000});
 for(let n=0;n<50;n++){if((await read()).estate.avatar.name==='Jamie')break;await new Promise(r=>setTimeout(r,100));}
 assert.deepEqual((await read()).estate.avatar,{name:'Jamie',palette:'indigo'});
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('[data-garden-enter]:enabled').click();
 await page.getByRole('button',{name:'Neighbourhood & store',exact:true}).click();
 dialog=page.getByRole('dialog',{name:'Room to grow',exact:true});
 await dialog.getByRole('button',{name:'Neighbours',exact:true}).click();
 await dialog.getByText('40 Garden tokens',{exact:true}).waitFor();
 assert.equal(await dialog.getByRole('button',{name:'At home here',exact:true}).count(),2);
 assert.equal(await dialog.getByLabel('Garden name',{exact:true}).inputValue(),'Jamie');
 assert.equal(await dialog.getByLabel(/^Outfit colour/).inputValue(),'indigo');
 await page.screenshot({path:'../artifacts/garden-neighborhood/browser/neighbours-desktop.png'});
 checks.push('Neighbour recruitment, nickname and outfit survive a page reload');
 assert.deepEqual(errors,[]);assert.deepEqual(rendererErrors,[]);
 await writeFile('../artifacts/garden-neighborhood/browser/resident-checks.json',JSON.stringify({state:'local synthetic account with real SQL',passed:true,checks},null,2));
 console.log('PASS two resident and appearance persistence checks');
} finally { await fixture.close(); }
