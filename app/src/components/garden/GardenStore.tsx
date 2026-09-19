"use client";
import { allIslandItems,itemDefinition } from "@/lib/garden/island-layout";
import { useState } from "react";
import { Armchair, Bird, Flower2, Home, Lamp, Package, Waves } from "lucide-react";
import { gardenPlots, gardenCatalog, gardenCategories, GARDEN_STORAGE_LIMIT, canPlaceGardenItem, gardenItemCells, type GardenEstate } from "@/lib/garden/neighborhood";
import type { useGardenNeighborhood } from "@/hooks/use-garden-neighborhood";
import s from "./neighborhood.module.css";
const icons:Record<string, typeof Home> = {furniture:Armchair,plants:Flower2,lights:Lamp,water:Waves,structures:Home,pets:Bird,decor:Package};
export function GardenStore({estate,account,zh}:{estate:GardenEstate;account:ReturnType<typeof useGardenNeighborhood>;zh:boolean}) {
 const belongings=allIslandItems(estate);
 const t=(en:string,cn:string)=>zh?cn:en;
 const [search,setSearch]=useState(""),[category,setCategory]=useState("all"),[itemId,setItemId]=useState("");
 const [chosenPlot,setChosenPlot]=useState(""),[rotation,setRotation]=useState(0),[notice,setNotice]=useState("");
 const plotId=estate.plots.includes(chosenPlot as typeof estate.plots[number])?chosenPlot:estate.plots[0];
 const plot=gardenPlots.find(p=>p.id===plotId), selected=belongings.find(i=>i.id===itemId);
 const selectedKind=itemDefinition(selected?.kind??"");
 const disabled=account.busy||!!account.pending;
 const products=gardenCatalog.filter(p=>(category==="all"||p.category===category)&&`${p.name} ${p.zh}`.toLowerCase().includes(search.trim().toLowerCase()));
 async function buy(id:string){const result=await account.command("buy_item",{target:id});if(result){setNotice(t("Added to storage. Choose it below to arrange.","已加入儲物箱，可在下面選取佈置。"));}}
 return <>
  <h3>{t("Make room for what you love","放低你鍾意嘅生活小物")}</h3>
  <p>{t("60 furnishings · seven collections · moving and storing are free.","60 件物件 · 七個分類 · 移動與收回免費。")}</p>
  <div className={s.formRow}>
   <label>{t("Search furnishings","搜尋物件")}<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder={t("Table, chair, tree…","枱、椅、樹…")}/></label>
   <label>{t("Collection","分類")}<select aria-label={t("Collection","分類")} value={category} onChange={e=>setCategory(e.target.value)}><option value="all">{t("All 60 items","全部 60 件")}</option>{Object.entries(gardenCategories).map(([id,names])=><option key={id} value={id}>{names[zh?1:0]}</option>)}</select></label>
  </div>
  <p role="status">{products.length} {t("items shown","件物件")} · {estate.items.length}/{GARDEN_STORAGE_LIMIT} {t("in your collection","已收藏")}{notice?` · ${notice}`:""}</p>
  <div className={s.catalogScroll} tabIndex={0} aria-label={t("Furniture catalog","家具目錄")}><div className={s.grid}>{products.map(p=>{const Icon=icons[p.category]??Package;return <article className={s.card} key={p.id} data-product={p.id}><Icon className={s.productIcon} style={{color:p.color}} size={34}/><h3>{zh?p.zh:p.name}</h3><p>{p.width} × {p.depth} {t("grid cells","格")}</p><button type="button" disabled={disabled||estate.balance<p.price||estate.items.length>=GARDEN_STORAGE_LIMIT} onClick={()=>void buy(p.id)}>{p.price} {t("tokens · buy","代幣 · 購買")}</button></article>;})}</div></div>
  <h3>{t("Arrange your belongings","佈置你的物件")}</h3>
  {!belongings.length?<p>{t("Choose your first item above.","在上面挑選第一件物件。")}</p>:<>
   <div className={s.formRow}>
    <label>{t("Item","物件")}<select aria-label={t("Item to arrange","佈置物件")} value={itemId} onChange={e=>{setItemId(e.target.value);const item=belongings.find(i=>i.id===e.target.value);if(item){setRotation(item.rotation);if(item.plot)setChosenPlot(item.plot);}}}><option value="">{t("Choose an item","選擇物件")}</option>{belongings.map((item,i)=>{const p=itemDefinition(item.kind)!;return <option key={item.id} value={item.id}>{i+1}. {zh?p.zh:p.name} · {item.plot?t("placed","已放置"):t("in storage","儲物箱")}</option>;})}</select></label>
    <label>{t("Island","島嶼")}<select aria-label={t("Island to arrange","佈置島嶼")} value={plotId??""} onChange={e=>setChosenPlot(e.target.value)}>{!estate.plots.length&&<option value="">{t("Buy an island first","請先購買島嶼")}</option>}{gardenPlots.filter(p=>estate.plots.includes(p.id)).map(p=><option key={p.id} value={p.id}>{zh?p.zh:p.name} · {p.grid} × {p.grid}</option>)}</select></label>
    <label>{t("Rotation","旋轉")}<select aria-label={t("Rotation","旋轉")} value={rotation} onChange={e=>setRotation(Number(e.target.value))}>{[0,1,2,3].map(r=><option key={r} value={r}>{r*90}°</option>)}</select></label>
   </div>
   {selectedKind&&<p>{zh?selectedKind.zh:selectedKind.name} · {rotation%2?selectedKind.depth:selectedKind.width} × {rotation%2?selectedKind.width:selectedKind.depth} {t("cells. Choose the top-left cell of its footprint.","格。請按物件佔地左上角的格子。")}</p>}
   {plot&&<><p>{plot.grid} × {plot.grid} · {plot.grid**2} {t("cells · scroll sideways on a small screen","格 · 小螢幕可左右捲動")}</p><div className={s.placementScroll} tabIndex={0} aria-label={t("Scrollable island grid","可捲動島嶼格板")}><div className={s.placement} style={{gridTemplateColumns:`repeat(${plot.grid}, minmax(44px, 1fr))`,minWidth:plot.grid*51+32}} aria-label={t("Furnishing spaces","佈置空位")}>{Array.from({length:plot.grid**2},(_,slot)=>{
     const occupant=belongings.find(i=>i.plot===plot.id&&i.slot!==null&&gardenItemCells(i.kind,plot.id,i.slot,i.rotation)?.includes(slot));
     const kind=itemDefinition(occupant?.kind??""),Icon=kind?icons[kind.category]??Package:null;
     return <button type="button" key={slot} data-occupied={!!occupant} data-selected={!!occupant&&occupant.id===itemId} title={kind?(zh?kind.zh:kind.name):undefined} aria-label={`${t("Space","位置")} ${slot+1}${kind?` · ${zh?kind.zh:kind.name}`:""}`} disabled={disabled||!canPlaceGardenItem(estate,itemId,plot.id,slot,rotation)} onClick={()=>void account.command("place",{target:itemId,plot:plot.id,slot,rotation})}>{Icon?<Icon size={20}/>:slot+1}</button>;
   })}</div></div></>}
   <button type="button" disabled={disabled||!itemId} onClick={()=>void account.command("place",{target:itemId,plot:null,rotation})}>{t("Return selected item to storage","將選取物件收回儲物箱")}</button>
  </>}
 </>;
}
