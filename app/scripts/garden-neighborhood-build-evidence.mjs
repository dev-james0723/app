import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {createHash} from "node:crypto";
export const manifestPath=".next-neighborhood-verify/garden-source-manifest.json";
async function walk(dir){const rows=await readdir(dir,{withFileTypes:true});return (await Promise.all(rows.map(r=>r.isDirectory()?walk(`${dir}/${r.name}`):`${dir}/${r.name}`))).flat();}
export async function neighborhoodBuildSources(){
 const paths=[...(await walk("src/components/garden")),...(await walk("src/lib/garden")),...(await walk("src/hooks")).filter(p=>/use-garden/.test(p)),...(await walk("src/lib/repositories")).filter(p=>/\/garden/.test(p)),"src/app/[locale]/(protected)/garden/page.tsx","src/app/[locale]/(protected)/garden/visit/page.tsx","src/app/api/garden/pets/route.ts","next.config.ts","src/middleware.ts","package-lock.json","supabase/migrations/20260909025956_garden_neighborhood.sql","supabase/migrations/20260912160000_garden_neighborhood_expansion.sql","supabase/migrations/20260912190000_garden_island_themes.sql","src/app/[locale]/(protected)/settings/page.tsx"];
 const unique=[...new Set(paths)].filter(p=>/\.(tsx?|css|json|sql)$/.test(p)&&!p.includes('.test.')).sort();
 return Object.fromEntries(await Promise.all(unique.map(async p=>[p,createHash("sha256").update(await readFile(p)).digest("hex")])));
}
export async function verifyNeighborhoodBuild(){const saved=JSON.parse(await readFile(manifestPath,"utf8"));assert.deepEqual(await neighborhoodBuildSources(),saved.sources,"Garden sources changed after the optimized build; rebuild before testing");return saved;}
