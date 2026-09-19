import {describe,it,expect} from "vitest";
import {gardenCatalog,gardenPlots,gardenItemCells,canPlaceGardenItem,gardenItemPosition,gardenLandContains,type EstateItem} from "./neighborhood";
import {createAdventure,navigateAdventure,stepAdventure} from "./adventure";
const item=(kind:string,slot:number,rotation=0):EstateItem=>({id:crypto.randomUUID(),kind,plot:"sunrise-estate",slot,rotation});
describe("island grids and catalog",()=>{
 it("retains old coordinates and offers twelve connected non-overlapping sized islands",()=>{
  expect(gardenPlots.length).toBe(12);expect(new Set(gardenPlots.map(p=>p.grid))).toEqual(new Set([4,6,10]));
  expect(gardenItemPosition({...item("bench",5),plot:"terrace"})).toEqual({x:20.15,z:-.85});
  for(const plot of gardenPlots){if(plot.parent)expect(gardenPlots.some(p=>p.id===plot.parent)).toBe(true);
   for(const other of gardenPlots.filter(p=>p.id!==plot.id))expect(Math.hypot(plot.x-other.x,plot.z-other.z)).toBeGreaterThan(plot.radius+other.radius);
   for(let slot=0;slot<plot.grid**2;slot++)expect(gardenLandContains(gardenItemPosition({...item("chair-1",slot),plot:plot.id})!,[plot.id])).toBe(true);
  }
 });
 it("has sixty unique products with rendered families and explicit prices",()=>{
  expect(gardenCatalog).toHaveLength(60);expect(new Set(gardenCatalog.map(p=>p.id)).size).toBe(60);expect(new Set(gardenCatalog.map(p=>p.model)).size).toBe(24);
  for(const p of gardenCatalog){expect(p.price).toBeGreaterThan(0);expect(p.name).toBeTruthy();expect(p.zh).toBeTruthy();}
 });
 it("rotates full footprints and blocks overlap wrapping and unowned plots",()=>{
  const sofa=item("sofa-1",9,1), chair=item("chair-1",30);const land={plots:["sunrise-estate" as const],items:[sofa,chair]};
  expect(gardenItemCells(sofa.kind,sofa.plot!,9,0)).toBeNull();expect(gardenItemCells(sofa.kind,sofa.plot!,9,1)).toEqual([9,19]);
  expect(canPlaceGardenItem(land,chair.id,"sunrise-estate",19,0)).toBe(false);expect(canPlaceGardenItem(land,chair.id,"sunrise-estate",20,0)).toBe(true);
  expect(canPlaceGardenItem(land,chair.id,"terrace",0,0)).toBe(false);expect(gardenItemCells("gazebo-1","sunrise-estate",88,0)).toEqual([88,89,98,99]);expect(gardenItemCells("gazebo-1","sunrise-estate",89,0)).toBeNull();
 });
 it("routes around a large furniture footprint on a large island",()=>{
  const state=createAdventure();state.phase="playing";state.land={plots:gardenPlots.map(p=>p.id),items:[item("gazebo-1",44)]};Object.assign(state.player,{x:65,z:-3});navigateAdventure(state,{x:73,z:3});
  for(let i=0;i<1800&&state.target;i++)stepAdventure(state,1/60,{x:0,z:0,yaw:0});expect(Math.hypot(state.player.x-73,state.player.z-3)).toBeLessThan(.3);
 });
 it("keeps a 240-item garden navigable without a long input stall",()=>{
  const state=createAdventure();state.phase="playing";
  const plots=gardenPlots.map(p=>p.id),islands=gardenPlots.filter(p=>p.grid===10);
  state.land={plots,items:Array.from({length:240},(_,i)=>({...item("chair-1",i%60),plot:islands[Math.floor(i/60)].id}))};
  Object.assign(state.player,{x:65,z:10});const start=performance.now();navigateAdventure(state,{x:74,z:10});
  expect(state.target).not.toBeNull();expect(performance.now()-start).toBeLessThan(1500);
 },30000);

});
