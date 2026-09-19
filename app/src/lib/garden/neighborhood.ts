import themeProps from "./island-props.json";
import { allIslandItems, itemDefinition, itemWorldPose, placementIssue } from "./island-layout";
import catalogData from "./neighborhood-catalog.json";
import plotData from "./neighborhood-plots.json";
import { z } from "zod";
import type { Point } from "./game";

export const GARDEN_NEIGHBORHOOD_EVENT = "mblos:garden-neighborhood-changed";
export const plotIds = ["terrace", "meadow", "orchard", "retreat", "tea-garden", "sunrise-estate", "wildwood", "cloud-estate", "pine-grove", "forest-estate", "moon-garden", "moon-estate"] as const;
export type GardenPlotId = (typeof plotIds)[number];
export const gardenPlots = plotData as (Omit<(typeof plotData)[number], "id" | "parent"> & { id: GardenPlotId; parent: GardenPlotId | null })[];
export const gardenCatalog = catalogData;
export const itemKinds = [...gardenCatalog,...themeProps].map(p => p.id) as [string, ...string[]];
export const GARDEN_STORAGE_LIMIT = 240;
export const gardenCategories = { furniture: ["Furniture", "枱凳與家具"], plants: ["Plants", "植物"], lights: ["Lights & sky", "燈光與星空"], water: ["Water", "水景"], structures: ["Structures", "建築與圍欄"], pets: ["For pets", "寵物用品"], decor: ["Decor", "裝飾"] } as const;
export const gardenResidents = [
  { id: "jun", name: "Jun", zh: "阿樹", role: "A gardener who enjoys a quiet walk", roleZh: "鍾意慢慢散步嘅園丁", price: 0, palette: "sage" },
  { id: "hana", name: "Hana", zh: "小花", role: "A botanist with a notebook", roleZh: "隨身帶住筆記簿嘅植物學家", price: 80, palette: "rose" },
  { id: "bo", name: "Bo", zh: "阿博", role: "A traveler who stops to read", roleZh: "鍾意停低閱讀嘅旅人", price: 120, palette: "indigo" },
] as const;
export const avatarPalette = { sage: "#738d73", clay: "#b57d64", indigo: "#6c80a3", rose: "#b88897" } as const;
const avatarSchema = z.object({ name: z.string().min(1).max(40), palette: z.enum(["sage", "clay", "indigo", "rose"]) });
export type GardenAvatar = z.infer<typeof avatarSchema>;
export const estateItemSchema = z.object({ id: z.string().uuid(), kind: z.enum(itemKinds), plot: z.enum(plotIds).nullable(), slot: z.number().int().min(0).max(99).nullable(), rotation: z.number().int().min(0).max(3), pose: z.object({x:z.number().finite(),z:z.number().finite(),angle:z.number().min(0).lt(360)}).nullable().optional(), origin:z.string().optional() });
export type EstateItem = z.infer<typeof estateItemSchema>;
export const estateSchema = z.object({
  version: z.literal(1), revision: z.number().int().nonnegative(), balance: z.number().int().nonnegative(),
  plots: z.array(z.enum(plotIds)).max(12), items: z.array(estateItemSchema).max(GARDEN_STORAGE_LIMIT),
  themes:z.record(z.string(),z.object({active:z.string(),owned:z.array(z.string())})).optional(), themeItems:z.array(estateItemSchema).max(456).optional(),
  residents: z.array(z.enum(["jun", "hana", "bo"])).max(3), avatar: avatarSchema,
});
export type GardenEstate = z.infer<typeof estateSchema>;
export type GardenLand = Pick<GardenEstate, "plots" | "items" | "themes" | "themeItems">;
export const visitorSchema = z.object({ session_id: z.string().uuid(), avatar: avatarSchema, last_seen: z.string(), wave_at: z.string().nullable() });
export const inviteSchema = z.object({ id: z.string().uuid(), expires_at: z.string(), uses: z.number().int(), max_uses: z.number().int(), revoked: z.boolean(), allow_avatar: z.boolean(), shared_count: z.number().int() });
export const neighborhoodSchema = z.object({ estate: estateSchema, invites: z.array(inviteSchema), visitors: z.array(visitorSchema), ledger: z.array(z.object({ amount: z.number().int(), reason: z.string(), created_at: z.string() })) });
export type GardenNeighborhood = z.infer<typeof neighborhoodSchema>;
export const shareChoiceSchema = z.object({ kind: z.enum(["goal", "project", "role_model"]), id: z.string().uuid(), title: z.string(), status: z.string().nullable(), progress: z.number().nullable() });
export type GardenShareChoice = z.infer<typeof shareChoiceSchema>;
export type GardenShareSelection = Pick<GardenShareChoice, "kind" | "id"> & { show_status: boolean; show_progress: boolean };
export const visitSchema = z.object({ session_id: z.string().uuid(), expires_at: z.string(), owner_avatar: avatarSchema, guest_avatar: avatarSchema, estate: estateSchema.omit({ balance: true, revision: true }), visitors: z.array(visitorSchema), cards: z.array(shareChoiceSchema), collection: z.array(z.enum(["grass", "sunflower", "lily", "orchid", "apple_tree"])), plant: z.enum(["grass", "sunflower", "lily", "orchid", "apple_tree"]), stage: z.number().int().min(1).max(5) });
export type GardenVisit = z.infer<typeof visitSchema>;
export type NeighborhoodFrame = { estate: GardenLand & Pick<GardenEstate, "residents" | "avatar">; visitors: z.infer<typeof visitorSchema>[] } | null;
export const emptyGardenLand: GardenLand = { plots: [], items: [] };

export function gardenItemFootprint(kind: string, rotation: number) {
  const item = itemDefinition(kind);
  const width = item?.width ?? 1, depth = item?.depth ?? 1;
  return rotation % 2 ? { width: depth, depth: width } : { width, depth };
}
/** Top-left anchor, clockwise quarter turns. Null means the footprint crosses an edge. */
export function gardenItemCells(kind: string, plotId: string, slot: number, rotation: number): number[] | null {
  const plot = gardenPlots.find(p => p.id === plotId);
  if (!plot || !Number.isInteger(slot) || slot < 0) return null;
  const { width, depth } = gardenItemFootprint(kind, rotation);
  if (slot % plot.grid + width > plot.grid || Math.floor(slot / plot.grid) + depth > plot.grid) return null;
  return Array.from({length: width * depth}, (_, i) => slot + i % width + Math.floor(i / width) * plot.grid);
}
export function canPlaceGardenItem(land: GardenLand, id: string, plot: string, slot: number, rotation: number): boolean {
  const item = allIslandItems(land).find(i => i.id === id);
  if (!item || !land.plots.some(p => p === plot) || !gardenItemCells(item.kind,plot,slot,rotation)) return false;
  const candidate={...item,plot:plot as GardenPlotId,slot,rotation,pose:null};
  return placementIssue(land,candidate)===null;
}
export function gardenItemPosition(item: EstateItem): Point | null {
  const plot = gardenPlots.find(p => p.id === item.plot);
  if (!plot) return null;
  if (item.pose) return {x:item.pose.x,z:item.pose.z};
  if (item.slot === null) return null;
  const {width, depth} = gardenItemFootprint(item.kind, item.rotation);
  return { x: plot.x + (item.slot % plot.grid - (plot.grid - width) / 2) * 1.7, z: plot.z + (Math.floor(item.slot / plot.grid) - (plot.grid - depth) / 2) * 1.7 };
}
export function gardenLandContains(p: Point, plots: readonly string[]): boolean {
  if (Math.hypot(p.x / 15.1, p.z / 12.8) <= 1.00001) return true;
  return gardenPlots.some(plot => plots.includes(plot.id) && (
    Math.hypot(p.x - plot.x, p.z - plot.z) <= plot.radius - 0.5 + 1e-5 ||
    (Math.abs(p.x - plot.bridge.x) <= plot.bridge.halfX + 1e-5 && Math.abs(p.z - plot.bridge.z) <= plot.bridge.halfZ + 1e-5)
  ));
}
/** Project into the union of owned land and bridges, never into unpurchased sky. */
export function projectGardenLand(p: Point, plots: readonly string[]): Point {
  if (gardenLandContains(p, plots)) return p;
  const edge = Math.max(1, Math.hypot(p.x / 15.1, p.z / 12.8));
  const choices: Point[] = [{ x: p.x / edge, z: p.z / edge }];
  for (const plot of gardenPlots.filter(q => plots.includes(q.id))) {
    const dx = p.x - plot.x, dz = p.z - plot.z, d = Math.max(1e-9, Math.hypot(dx, dz));
    choices.push({ x: plot.x + dx / d * Math.min(d, plot.radius - 0.5), z: plot.z + dz / d * Math.min(d, plot.radius - 0.5) });
    choices.push({ x: Math.max(plot.bridge.x - plot.bridge.halfX, Math.min(plot.bridge.x + plot.bridge.halfX, p.x)), z: Math.max(plot.bridge.z - plot.bridge.halfZ, Math.min(plot.bridge.z + plot.bridge.halfZ, p.z)) });
  }
  return choices.reduce((best, next) => Math.hypot(next.x - p.x, next.z - p.z) < Math.hypot(best.x - p.x, best.z - p.z) ? next : best);
}
const obstacleCache = new WeakMap<GardenLand, {items: EstateItem[]; plots: GardenPlotId[]; obstacles: {x:number;z:number;radius:number}[]}>();
export function gardenLandObstacles(land?: GardenLand) {
  if (!land) return [];
  const cached = obstacleCache.get(land);
  if (cached?.items === land.items && cached.plots === land.plots) return cached.obstacles;
  const obstacles = allIslandItems(land).flatMap(item => {
    const p = gardenItemPosition(item);
    if (!p || !land?.plots.includes(item.plot!)) return [];
    if (gardenCatalog.find(k => k.id === item.kind)?.model === "rug") return [];
    if(item.pose){const d=itemDefinition(item.kind),pose=itemWorldPose(item)!;const w=d?.width??1,h=d?.depth??1,a=pose.angle*Math.PI/180;
      return Array.from({length:w*h},(_,i)=>{const dx=(i%w-(w-1)/2)*1.7,dz=(Math.floor(i/w)-(h-1)/2)*1.7;return {x:p.x+dx*Math.cos(a)+dz*Math.sin(a),z:p.z-dx*Math.sin(a)+dz*Math.cos(a),radius:.68};});}
    const plot = gardenPlots.find(q => q.id === item.plot)!;
    return (gardenItemCells(item.kind, plot.id, item.slot!, item.rotation) ?? []).map(slot => ({
      x: plot.x + (slot % plot.grid - (plot.grid - 1) / 2) * 1.7,
      z: plot.z + (Math.floor(slot / plot.grid) - (plot.grid - 1) / 2) * 1.7,
      radius: item.kind === "pergola" ? 0.62 : 0.48,
    }));
  });
  obstacleCache.set(land, {items:land.items, plots:land.plots, obstacles});
  return obstacles;
}
export function newGardenInviteCode(): string { return crypto.randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase(); }
export function normalizeGardenInviteCode(code: string): string { return code.replace(/[\s-]/g, "").toUpperCase(); }
export function formatGardenInviteCode(code: string): string { return normalizeGardenInviteCode(code).match(/.{1,4}/g)?.join("-") ?? ""; }
