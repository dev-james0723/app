"use client";
import { islandThemes,islandSize } from "@/lib/garden/island-layout";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Home, Lamp, X, Coins, Users, ArrowUpRight, Compass } from "lucide-react";
import type { useGardenNeighborhood } from "@/hooks/use-garden-neighborhood";
import { gardenNeighborhoodRepository } from "@/lib/repositories/garden-neighborhood";
import { gardenPlots, gardenResidents, avatarPalette, newGardenInviteCode, formatGardenInviteCode, type GardenPlotId, type GardenShareChoice, type GardenShareSelection } from "@/lib/garden/neighborhood";
import type { Point } from "@/lib/garden/game";
import { GardenStore } from "./GardenStore";
import s from "./neighborhood.module.css";
type Account = ReturnType<typeof useGardenNeighborhood>;
export function GardenNeighborhoodPanel({ userId, zh, account, onClose, onWalk, onLifeStep, onArrange }: {userId: string; zh:boolean; account:Account;onClose:()=>void;onWalk:(p:Point)=>void;onLifeStep?:()=>void;onArrange?:(plot:GardenPlotId)=>void}) {
  const t=(en:string,cn:string)=>zh?cn:en;
  const dialog=useRef<HTMLDialogElement>(null);
  const [tab,setTab]=useState<"land"|"store"|"people"|"visit">("land");
  const [choices,setChoices]=useState<GardenShareChoice[]>([]);const [choiceError,setChoiceError]=useState("");const [selection,setSelection]=useState<GardenShareSelection[]>([]);
  const [hours,setHours]=useState(1),[maxUses,setMaxUses]=useState(1),[allowAvatar,setAllowAvatar]=useState(false),[code,setCode]=useState("");
  const [nameDraft,setName]=useState<string|null>(null);
  const [paletteDraft,setPalette]=useState<keyof typeof avatarPalette|null>(null);
  const name=nameDraft??account.data?.estate.avatar.name??"Gardener";
  const palette=paletteDraft??account.data?.estate.avatar.palette??"sage";
  const [fallbackTheme,setFallbackTheme]=useState("meadow");
  const [notice,setNotice]=useState("");
  useEffect(()=>{dialog.current?.showModal();},[]);
  useEffect(()=>{let live=true;gardenNeighborhoodRepository.choices(userId).then(rows=>{if(live)setChoices(rows);}).catch(e=>{if(live)setChoiceError(e.message);});return()=>{live=false;};},[userId]);
  const data=account.data, estate=data?.estate;
  const disabled=account.busy||!!account.pending;
  const buy=async(action:string,target:string)=>{setNotice("");const result=await account.command(action,{target});if(result)setNotice(t("Saved to your garden.","已儲存到你的花園。"));};
  const invite=async()=>{const next=newGardenInviteCode();const result=await account.command("invite",{code:next,hours,max_uses:maxUses,allow_avatar:allowAvatar,shares:selection});if(result)setCode(next);};
  const retry=async()=>{const pending=account.pending;const result=await account.retry();if(result&&pending?.action==="invite")setCode(String(pending.value.code));};
  return <dialog ref={dialog} className={s.dialog} onCancel={e=>{e.preventDefault();onClose();}} aria-labelledby="neighborhood-title" onKeyDown={e=>e.stopPropagation()}>
    <header className={s.header}><div><span className={s.eyebrow}>MY GARDEN / A LITTLE MORE ROOM</span><h2 id="neighborhood-title">{t("Room to grow", "讓生活，長成一片風景")}</h2><p>{t("A place for your next chapter, and a little company.","為下一段生活留一個位置，也多一點陪伴。")}</p></div><button type="button" onClick={onClose} aria-label={t("Close neighbourhood","關閉鄰里")}><X/></button></header>
    <div className={s.topline}><span className={s.wallet}><Coins size={17}/>{estate?.balance??"—"} {t("Garden tokens","花園代幣")}</span><span>{t("Your land and belongings stay with you.","土地與收藏會一直保留。")}</span></div>
    <nav className={s.tabs} aria-label={t("Neighbourhood sections","鄰里分類")}>{([['land',Home,t("Expand","擴地")],['store',Lamp,t("Store & arrange","商店與佈置")],['people',Users,t("Neighbours","鄰居")],['visit',Compass,t("Invitations","邀請")]] as const).map(([id,Icon,label])=><button type="button" key={id} aria-current={tab===id?"page":undefined} onClick={()=>setTab(id)}><Icon size={17}/>{label}</button>)}</nav>
    <div className={s.body}>
      {account.loading&&<p role="status">{t("Opening your neighbourhood…","正在打開鄰里…")}</p>}
      {account.error&&<div role="alert" className={s.error}>{account.error} <button type="button" disabled={account.busy} onClick={()=>void (account.pending?retry():account.refresh())}>{t("Retry","重試")}</button></div>}
      {account.pending&&!account.busy&&<p className={s.error}>{t("A save is waiting for confirmation. Retry it before making another change.","有一筆儲存等待確認，請先重試再作其他變更。")}<button type="button" onClick={()=>void retry()}>{t("Check pending save","確認待存記錄")}</button></p>}
      {notice&&<p role="status">{notice}</p>}
      {estate&&tab==="land"&&<>
        <div className={s.landHero}><span className={s.islandDrawing} aria-hidden="true">☁<i/><b/></span><div><span className={s.eyebrow}>{t("YOUR SKY ARCHIPELAGO","你的天空群島")}</span><h3>{t("One new corner at a time.","逐個小角落，慢慢長大。")}</h3><p>{t("New islands connect by footbridges. Walk across, plant a reading corner, or make room for friends.","新島嶼會以小橋連接。行過去佈置閱讀角落，或者為朋友留個位置。")}</p></div></div>
        {!onArrange&&<label>{t("Island theme","島嶼主題")}<select aria-label={t("Island theme","島嶼主題")} value={fallbackTheme} onChange={e=>setFallbackTheme(e.target.value)}>{islandThemes.map(v=><option key={v.id} value={v.id}>{zh?v.zh:v.name}</option>)}</select></label>}
        <div className={s.grid}>{gardenPlots.map((p,i)=>{const theme=islandThemes.find(v=>v.id===fallbackTheme)!,total=p.price+(onArrange?0:theme.fees[islandSize(p)]);const owned=estate.plots.includes(p.id),locked=!!p.parent&&!estate.plots.includes(p.parent);return <article key={p.id} className={s.card}><span className={s.number}>{String(i+1).padStart(2,"0")} / {owned?t("YOURS","已擁有"):t("NEW LAND","新土地")}</span><h3>{zh?p.zh:p.name}</h3><div className={s.sizeSample} aria-hidden="true"><i style={{width:p.radius*4,height:p.radius*2}}/></div><p>{p.grid} × {p.grid} · {p.grid**2} {t("furnishing cells","個佈置格")}<br/>{p.grid===10?t("Large · close to your main island","大島 · 接近主島大小"):p.grid===6?t("Medium · room for a gathering","中島 · 足夠相聚的空間"):t("Small · a quiet corner","小島 · 靜心角落")}<br/>{t("Connects to","連接至")} {p.parent?(zh?gardenPlots.find(q=>q.id===p.parent)!.zh:gardenPlots.find(q=>q.id===p.parent)!.name):t("Main island","主島")}</p><button type="button" disabled={!owned&&(disabled||locked||estate.balance<total)} onClick={()=>owned?onWalk({x:p.x,z:p.z}):void account.command("buy_land",{target:p.id,theme:onArrange?"meadow":fallbackTheme})}>{owned?<><ArrowUpRight size={16}/>{t("Walk here","走過去")}</>:locked?t("Buy the connecting island first","先購買相連島嶼"):`${total} ${t("tokens · buy island","代幣 · 購買小島")}`}</button>{!onArrange&&owned&&<button disabled={disabled} onClick={()=>void account.command("theme",{target:p.id,theme:fallbackTheme})}>{t("Apply theme","套用主題")} · {estate.themes?.[p.id]?.owned.includes(fallbackTheme)?0:theme.fees[islandSize(p)]}</button>}{onArrange&&<button type="button" disabled={locked} onClick={()=>onArrange(p.id)}>{owned?t("Arrange in world / themes","島上佈置／主題"):t("Preview themes & buy","預覽主題及購買")}</button>}</article>;})}</div>
        {onLifeStep && <button type="button" onClick={onLifeStep}>{t("Choose a life step by the pond →", "到生活池選擇一小步 →")}</button>}
        <p className={s.note}>{onLifeStep ? t("You start with 120 tokens. Each eligible life step verified by the Garden grants 20; a completed daily expedition grants 5. Repeating a saved action gives no extra tokens.","初次獲得 120 代幣。花園核實的生活行動每項獎勵 20；每日探險完成獎勵 5。同一筆已儲存行動不會重複發放。") : t("You start with 120 tokens. Finish a daily expedition to earn 5 more. Repeating the same saved expedition gives no extra tokens.", "初次獲得 120 代幣，每日探險完成獎勵 5。同一天的探險不會重複發放。")}</p>
      </>}
      {estate&&tab==="store"&&<GardenStore estate={estate} account={account} zh={zh}/> }
      {estate&&tab==="people"&&<><h3>{t("A little less alone","多一點陪伴")}</h3><p>{t("Neighbours take gentle walks and rest in your garden.","鄰居會在花園慢慢散步、停低休息。")}</p><div className={s.grid}>{gardenResidents.map(r=><article className={s.card} key={r.id}><div className={s.portrait} style={{background:avatarPalette[r.palette]}}><Users size={35}/></div><h3>{zh?r.zh:r.name}</h3><p>{zh?r.roleZh:r.role}</p><button type="button" disabled={disabled||estate.residents.includes(r.id)||estate.balance<r.price} onClick={()=>void buy("resident",r.id)}>{estate.residents.includes(r.id)?t("At home here","已在花園陪伴"):`${r.price} ${t("tokens · prepare a welcome","代幣 · 準備歡迎角落")}`}</button></article>)}</div>
        <h3>{t("How you appear to friends","朋友眼中的你")}</h3><div className={s.formRow}><label>{t("Garden name","花園暱稱")}<input maxLength={40} value={name} onChange={e=>setName(e.target.value)}/></label><label>{t("Outfit colour","衣服顏色")}<select value={palette} onChange={e=>setPalette(e.target.value as typeof palette)}>{Object.keys(avatarPalette).map(p=><option key={p} value={p}>{p}</option>)}</select></label><button type="button" disabled={disabled||!name.trim()} onClick={()=>void account.command("avatar",{name,palette})}>{t("Save appearance","儲存外觀")}</button></div>
        <p className={s.note}>{t("Friends who opt in appear as visiting likenesses. Their walking is animated locally; this is not live multiplayer movement.","朋友同意後可顯示到訪化身。散步由本機動畫呈現，並非對方即時操控的位置。")}</p>
        {data.visitors.map(v=><div className={s.formRow} key={v.session_id}><span>{v.avatar.name}</span><button type="button" disabled={disabled} onClick={()=>void buy("kick",v.session_id)}>{t("End this visit","結束這次到訪")}</button></div>)}
      </>}
      {estate&&tab==="visit"&&<>
        <div className={s.formRow}><h3>{t("Invite someone over","邀請朋友來坐坐")}</h3><Link href={`/${zh?"zh-hk":"en"}/garden/visit`}>{t("Visit a friend →","參觀朋友 →")}</Link></div>
        <p>{t("Visitors sign in and enter your temporary code. Your life information starts private; select individual records below.","訪客登入後輸入臨時邀請碼。生活資料預設不公開，你可以逐項選擇分享。")}</p>
        <div className={s.formRow}><label>{t("Expires after","有效時間")}<select value={hours} onChange={e=>setHours(Number(e.target.value))}>{[1,6,24].map(n=><option key={n} value={n}>{n} {t("hours","小時")}</option>)}</select></label><label>{t("Maximum guests","訪客上限")}<select value={maxUses} onChange={e=>setMaxUses(Number(e.target.value))}>{[1,5,10].map(n=><option key={n} value={n}>{n}</option>)}</select></label></div>
        <label className={s.check}><input type="checkbox" checked={allowAvatar} onChange={e=>setAllowAvatar(e.target.checked)}/>{t("Allow visitors to show their character, with their agreement","訪客同意後，可以顯示他們的角色")}</label>
        <h4>{t("Choose up to 12 records","選擇最多 12 項資料")}</h4>{choiceError&&<p role="alert">{choiceError}</p>}
        <div className={s.choices}>{choices.map(choice=>{const selected=selection.find(s=>s.id===choice.id&&s.kind===choice.kind);const setField=(field:"show_status"|"show_progress",value:boolean)=>setSelection(rows=>rows.map(r=>r===selected?{...r,[field]:value}:r));return <div className={s.choice} key={`${choice.kind}:${choice.id}`}><label><input type="checkbox" checked={!!selected} disabled={!selected&&selection.length>=12} onChange={e=>setSelection(rows=>e.target.checked?[...rows,{id:choice.id,kind:choice.kind,show_status:false,show_progress:false}]:rows.filter(r=>r!==selected))}/><span><small>{choice.kind}</small>{choice.title}</span></label>{selected&&<div className={s.formRow}>{choice.status&&<label><input type="checkbox" checked={selected.show_status} onChange={e=>setField("show_status",e.target.checked)}/>{t("Include status","包含狀態")}</label>}{choice.kind==="project"&&<label><input type="checkbox" checked={selected.show_progress} onChange={e=>setField("show_progress",e.target.checked)}/>{t("Include task completion %","包含任務完成百分比")}</label>}</div>}</div>;})}</div>
        <div className={s.preview}><strong>{t("What your guest will see","訪客可見內容預覽")}</strong><p>{t("Your islands, furnishings, neighbours, garden nickname and plants.","你的島嶼、擺設、鄰居、花園暱稱及植物。")}</p>{selection.map(r=>{const c=choices.find(c=>c.id===r.id&&c.kind===r.kind)!;return <p key={`${r.kind}:${r.id}`}>{c.title}{r.show_status&&c.status?` · ${c.status}`:""}{r.show_progress&&c.progress!==null?` · ${c.progress}%`:""}</p>;})}{!selection.length&&<p>{t("No life records shared.","沒有分享任何生活資料。")}</p>}</div>
        <button type="button" className={s.primary} disabled={disabled} onClick={()=>void invite()}>{t("Create invitation","建立邀請碼")}</button>
        {code&&<div className={s.code}><output aria-label={t("Invitation code","邀請碼")}>{formatGardenInviteCode(code)}</output><button type="button" onClick={()=>void navigator.clipboard.writeText(formatGardenInviteCode(code)).then(()=>setNotice(t("Code copied.","已複製邀請碼。"))).catch(()=>setNotice(t("Select and copy the code above.","請選取上面的邀請碼手動複製。")))}>{t("Copy code","複製邀請碼")}</button></div>}
        <p className={s.note}>{t("Only someone with the code can enter. Share it with people you trust. Ending access cannot erase screenshots or information already seen.","持有邀請碼的人可以進入，請只傳給你信任的人。撤銷存取無法收回對方已看過或截圖的內容。")}</p>
        <h4>{t("Your invitations","你的邀請")}</h4>{data.invites.map(i=><article className={s.invite} key={i.id}><span>{i.revoked?t("Revoked","已撤銷"):new Date(i.expires_at)<new Date()?t("Expired","已過期"):t("Active","生效中")} · {i.uses}/{i.max_uses} · {i.shared_count} {t("records","項資料")}<small>{new Date(i.expires_at).toLocaleString()}</small></span><button type="button" disabled={disabled||i.revoked} onClick={()=>void buy("unshare",i.id)}>{t("Unshare all records","停止分享資料")}</button><button type="button" disabled={disabled||i.revoked} onClick={()=>void buy("revoke",i.id)}>{t("Revoke code & visits","撤銷邀請及到訪")}</button></article>)}
      </>}
    </div>
  </dialog>;
}
