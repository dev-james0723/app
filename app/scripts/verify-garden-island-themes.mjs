import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
// Stable working directory even when invoked from the wrapper repository.
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const mode=process.argv[2]??'unit';
const files=['island-layout','neighborhood','neighborhood-expansion','preset-pets','preset-routing','sky-garden','adventure','adventure-collision','persistence'].map(name=>`src/lib/garden/${name}.test.ts`);
const changed=['components/garden/GardenWorldEditor.tsx','components/garden/island-editor-world.ts','components/garden/island-landscape.ts','components/garden/garden-item-model.ts','components/garden/neighborhood-world.ts','components/garden/GardenNeighborhoodPanel.tsx','components/garden/GardenStore.tsx','components/garden/AdventureScene.tsx','components/garden/GardenAdventure.tsx','components/garden/gardener-motion.ts','lib/garden/neighborhood.ts','lib/garden/island-layout.ts','lib/garden/island-seating.ts','lib/garden/adventure.ts'];
const run=(file,...args)=>execFileSync(process.execPath,[file,...args],{stdio:'inherit'});
if(mode==='unit'){run('node_modules/typescript/bin/tsc','--noEmit','-p','tsconfig.neighborhood-verify.json');run('node_modules/eslint/bin/eslint.js',...changed.map(p=>'src/'+p));run('node_modules/vitest/vitest.mjs','run',...files);}
else if(mode==='db')run('scripts/verify-garden-island-themes-db.mjs');
else if(mode==='build')run('scripts/build-garden-neighborhood-verify.mjs');
else if(mode==='browser')run('scripts/verify-garden-island-themes-ui.mjs');
else throw Error('Choose unit, db, build, or browser. Browser requires the local fixture server.');
