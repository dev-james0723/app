import {describe,it,expect} from "vitest";
import {createAdventure,navigateAdventure,stepAdventure,moveAdventure,ADVENTURE} from "./adventure";
import {gardenLandContains,gardenPlots,gardenLandObstacles,gardenItemPosition,type GardenEstate} from "./neighborhood";
import {pushOutside} from "./adventure-collision";
const estate:GardenEstate={version:1,revision:0,balance:0,plots:gardenPlots.map(p=>p.id),items:[],residents:["jun"],avatar:{name:"Test gardener",palette:"sage"}};
describe("permanent garden expansion",()=>{
 it("lets taps route over each bridge, reach the island and return without crossing sky",()=>{
  const state=createAdventure("2026-09-09");state.land=estate;state.phase="playing";
  for(const destination of [...gardenPlots.map(p=>({x:p.x,z:p.z})),{x:0,z:4}]){
   navigateAdventure(state,destination);expect(state.target).not.toBeNull();
   for(let i=0;i<10000&&state.target;i++){stepAdventure(state,1/60,{x:0,z:0,yaw:0});expect(gardenLandContains(state.player,estate.plots)).toBe(true);}
   expect(Math.hypot(state.player.x-destination.x,state.player.z-destination.z)).toBeLessThan(.3);
   expect(state.target).toBeNull();
  }
 },30_000);
 it("cannot walk into unpurchased islands even with a long movement request",()=>{
  const land={...estate,plots:[]};const point=moveAdventure({x:10,z:0},{x:40,z:0},land);
  expect(Math.hypot(point.x/ADVENTURE.radiusX,point.z/ADVENTURE.radiusZ)).toBeLessThanOrEqual(1.00001);
  expect(point.x).toBeLessThan(16);
 });
 it("keeps dash and manual movement inside bought land and out of its furnishings",()=>{
  const item={id:"00000000-0000-4000-8000-000000000099",kind:"bench" as const,plot:"terrace" as const,slot:5,rotation:0};const land={...estate,items:[item]};const position=gardenItemPosition(item)!;
  const state=createAdventure("2026-09-09");state.land=land;state.phase="playing";Object.assign(state.player,{x:position.x,z:position.z+2});
  for(let i=0;i<500;i++){stepAdventure(state,.05,{x:i<200?0:1,z:-1,yaw:0,dash:true});expect(gardenLandContains(state.player,land.plots),JSON.stringify({frame:i,player:state.player})).toBe(true);for(const obstacle of gardenLandObstacles(land)){const pushed=pushOutside(state.player,obstacle,ADVENTURE.playerRadius-1e-5);expect(Math.hypot(pushed.x-state.player.x,pushed.z-state.player.z)).toBeLessThan(1e-5);}}
 });
 it("routes around a placed object and leaves stored items outside collision space",()=>{
  const state=createAdventure("2026-09-09");state.phase="playing";const item={id:"00000000-0000-4000-8000-000000000099",kind:"tree" as const,plot:"terrace" as const,slot:10,rotation:1};state.land={...estate,items:[item]};Object.assign(state.player,{x:18,z:1});const destination={x:24,z:1};navigateAdventure(state,destination);
  for(let i=0;i<1500&&state.target;i++)stepAdventure(state,1/60,{x:0,z:0,yaw:0});expect(Math.hypot(state.player.x-24,state.player.z-1)).toBeLessThan(.3);
  expect(gardenLandObstacles({...estate,items:[{...item,plot:null,slot:null}]})).toEqual([]);
 });
});
