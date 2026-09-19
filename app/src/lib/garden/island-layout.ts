import themes from './island-themes.json';
import props from './island-props.json';
import { gardenCatalog, gardenPlots, gardenItemPosition, type EstateItem, type GardenLand, type GardenPlotId } from './neighborhood';
import type { Point } from './game';
export const islandThemes = themes;
export const islandProps = props;
export const itemDefinition = (kind:string) => gardenCatalog.find(p=>p.id===kind) ?? props.find(p=>p.id===kind);
export const islandSize = (plot:typeof gardenPlots[number]) => plot.grid===4?0:plot.grid===6?1:2;
export const themeDefinition = (id?:string) => themes.find(t=>t.id===id) ?? themes[0];
export const allIslandItems = (land:GardenLand):EstateItem[] => [...land.items,...(land.themeItems??[])];
export type WorldPose = {x:number;z:number;angle:number};
export function itemWorldPose(item:EstateItem):WorldPose|null { const p=gardenItemPosition(item);return p?{...p,angle:item.pose?.angle??item.rotation*90}:null; }
export function itemBounds(item:EstateItem) {
 const pose=itemWorldPose(item);if(!pose)return null;
 const d=itemDefinition(item.kind);return {...pose,halfX:((d?.width??1)*1.7-.3)/2,halfZ:((d?.depth??1)*1.7-.3)/2};
}
export type Bounds=NonNullable<ReturnType<typeof itemBounds>>;
export function corners(b:Bounds):Point[]{const a=b.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return [-1,1].flatMap(x=>[-1,1].map(z=>({x:b.x+x*b.halfX*c+z*b.halfZ*s,z:b.z-x*b.halfX*s+z*b.halfZ*c})));}
/** Separating axis test, same clockwise convention and clearance as SQL. */
export function boundsOverlap(a:Bounds,b:Bounds){
 for(const angle of [a.angle,b.angle])for(const offset of [0,90]){const r=(angle+offset)*Math.PI/180,axis={x:Math.cos(r),z:-Math.sin(r)};const p=corners(a).map(v=>v.x*axis.x+v.z*axis.z),q=corners(b).map(v=>v.x*axis.x+v.z*axis.z);if(Math.max(...p)<=Math.min(...q)+.00001||Math.max(...q)<=Math.min(...p)+.00001)return false;}return true;
}
export function placementIssue(land:GardenLand,item:EstateItem):'unowned'|'edge'|'entrance'|'overlap'|null {
 if(!item.plot)return null;const plot=gardenPlots.find(p=>p.id===item.plot);const b=itemBounds(item);
 if(!plot||!land.plots.includes(plot.id)||!b)return 'unowned';
 if(corners(b).some(p=>Math.hypot(p.x-plot.x,p.z-plot.z)>plot.radius-.8))return 'edge';
 const horizontal=Math.abs(plot.entry.x-plot.x)>Math.abs(plot.entry.z-plot.z);
 const entry:Bounds={x:(plot.entry.x+plot.x)/2,z:(plot.entry.z+plot.z)/2,angle:0,halfX:horizontal?Math.abs(plot.entry.x-plot.x)/2:.8,halfZ:horizontal?.8:Math.abs(plot.entry.z-plot.z)/2};
 if(boundsOverlap(b,entry))return 'entrance';
 if(allIslandItems(land).some(other=>other.id!==item.id&&other.plot===item.plot&&!!itemBounds(other)&&boundsOverlap(b,itemBounds(other)!)))return 'overlap';
 return null;
}
export function snapIslandPoint(p:Point,plot:typeof gardenPlots[number],step:number):Point {return {x:plot.x+Math.round((p.x-plot.x)/step)*step,z:plot.z+Math.round((p.z-plot.z)/step)*step};}
export function previewThemeItems(plotId:GardenPlotId,themeId:string):EstateItem[]{const p=gardenPlots.find(p=>p.id===plotId)!;return themeDefinition(themeId).layouts[islandSize(p)].map((q,i)=>({id:`preview-${i}`,kind:q.kind,plot:plotId,slot:null,rotation:0,pose:{x:p.x+q.x,z:p.z+q.z,angle:q.angle},origin:`${plotId}:${themeId}`}));}
export type IslandEditorFrame={plot:GardenPlotId;draft:EstateItem|null;valid:boolean;grid:boolean;step:number;pan:Point;preview?:GardenLand;onPoint:(p:Point,pick:boolean)=>void}|null;
