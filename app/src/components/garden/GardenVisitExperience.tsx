"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { ArrowUp,ArrowDown,ArrowLeft,ArrowRight,Eye,EyeOff,Hand,LogOut,ZoomIn,ZoomOut } from "lucide-react";
import { emitOSBuddyEvent } from "@/lib/os-buddy/os-buddy-events";
import { useAuth } from "@/hooks/use-auth";
import { useAppStore } from "@/stores/app-store";
import { useReducedMotion } from "framer-motion";
import { gardenNeighborhoodRepository as repository } from "@/lib/repositories/garden-neighborhood";
import { normalizeGardenInviteCode, gardenPlots, gardenCatalog, type GardenVisit, type NeighborhoodFrame } from "@/lib/garden/neighborhood";
import { createAdventure, navigateAdventure, stepAdventure } from "@/lib/garden/adventure";
import { GARDEN_CAMERA_RANGE, sampleGardenAtmosphere } from "@/lib/garden/presentation";
import type { AdventureCamera,AdventureDraw } from "./AdventureScene";
import type { Point } from "@/lib/garden/game";
import s from "./neighborhood.module.css";
const Scene=dynamic(()=>import("./AdventureScene"),{ssr:false});
export function GardenVisitExperience(){
  const {user,isLoading}=useAuth();const zh=useAppStore(s=>s.language).startsWith("zh");
  if(isLoading)return <p>{zh?"正在連接…":"Connecting…"}</p>;
  if(!user)return <p>{zh?"登入以參觀花園。":"Sign in to visit a garden."}</p>;
  return <AccountVisit key={user.id} userId={user.id} zh={zh}/>;
}
function AccountVisit({userId,zh}:{userId:string;zh:boolean}){
  const t=useCallback((en:string,cn:string)=>zh?cn:en,[zh]);
  const [code,setCode]=useState(""),[showAvatar,setShowAvatar]=useState(false),[visit,setVisit]=useState<GardenVisit|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[resumeId,setResumeId]=useState<string|null>(null);
  const session=useRef<string|null>(null),live=useRef(true),lock=useRef(false),generation=useRef(0);const storageKey=`mblos:garden-visit:v1:${userId}`;
  const clear=useCallback((message:string)=>{setVisit(null);setError(message);},[]);
  const request=useCallback(async(action:"enter"|"read"|"wave",value:Record<string,unknown>)=>{
    if(lock.current)return;lock.current=true;if(action==="enter"){session.current=null;setResumeId(null);try{sessionStorage.removeItem(storageKey);}catch{}}const seq=++generation.current;setBusy(true);
    try{const packet=await repository.visit(userId,action,value);if(!live.current||seq!==generation.current)return;
      session.current=packet.session_id;setResumeId(packet.session_id);setVisit(packet);setError("");setCode("");try{sessionStorage.setItem(storageKey,packet.session_id);}catch{}
    }catch(e){if(live.current&&seq===generation.current)clear(e instanceof Error?e.message:t("This visit is unavailable.","暫時無法參觀。"));}
    finally{lock.current=false;if(live.current&&seq===generation.current)setBusy(false);}
  },[userId,storageKey,clear,t]);
  // Hydrate the opaque session identifier from this tab, then revalidate with the server.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(()=>{const counter=generation;live.current=true;try{const id=sessionStorage.getItem(storageKey);if(id){session.current=id;setResumeId(id);void request("read",{session_id:id});}}catch{}
    const update=()=>{if(document.hidden){generation.current++;setVisit(null);setBusy(false);return;}if(session.current)void request("read",{session_id:session.current});};
    const timer=setInterval(()=>{if(!document.hidden&&session.current)void request("read",{session_id:session.current});},10_000);document.addEventListener("visibilitychange",update);
    return()=>{live.current=false;counter.current++;clearInterval(timer);document.removeEventListener("visibilitychange",update);};
  },[storageKey,request]);
  useEffect(()=>{if(!visit)return;const ttl=Date.parse(visit.expires_at)-Date.now();const timeout=setTimeout(()=>clear(t("This invitation has expired.","邀請已過期。")),Math.max(0,ttl));return()=>clearTimeout(timeout);},[visit,clear,t]);
  const leave=async()=>{const id=session.current;generation.current++;session.current=null;setVisit(null);setResumeId(null);setError("");setBusy(false);try{sessionStorage.removeItem(storageKey);}catch{}if(id)try{await repository.leave(userId,id);}catch{setError(t("You have left. The host's visitor indicator will clear within one minute.","你已離開，主人畫面上的到訪提示會在一分鐘內消失。"));}};
  return <div className={s.visit}>
    {!visit?<div className={s.visitForm}><span className={s.eyebrow}>MY GARDEN / VISITING HOURS</span><h1>{t("A garden to visit","去朋友的花園坐坐")}</h1><p>{t("Enter the temporary invitation code your friend shared with you.","輸入朋友給你的臨時邀請碼。")}</p>{error&&<p className={s.error} role="alert">{error}</p>}
      <form onSubmit={e=>{e.preventDefault();void request("enter",{code:normalizeGardenInviteCode(code),show_avatar:showAvatar});}}><label>{t("Invitation code","邀請碼")}<input type="text" autoComplete="off" spellCheck={false} maxLength={32} value={code} onChange={e=>setCode(e.target.value)} placeholder="ABCD-EF12-…" required/></label><label className={s.check}><input type="checkbox" checked={showAvatar} onChange={e=>setShowAvatar(e.target.checked)}/>{t("Show my character if the host allows it","主人允許時，顯示我的角色")}</label><button className={s.primary} type="submit" disabled={busy||normalizeGardenInviteCode(code).length!==20}>{busy?t("Connecting…","正在連接…"):t("Visit garden","進入花園")}</button></form>
      <p>{t("Only the host's selected life records will be visible. Visiting does not change their garden.","你只會看到主人選擇分享的生活資料，參觀不會改動對方的花園。")}</p>{resumeId&&<button type="button" disabled={busy} onClick={()=>void request("read",{session_id:resumeId})}>{t("Retry last visit","重試上次到訪")}</button>} <Link href={`/${zh?"zh-hk":"en"}/garden`}>{t("My garden","返回我的花園")}</Link>
    </div>:<>
      <header className={s.visitHeader}><div><span className={s.eyebrow}>{t("A TEMPORARY VISIT","短暫到訪")}</span><h1>{visit.owner_avatar.name}{t("’s garden","的花園")}</h1><p>{t("Access until","可參觀至")} {new Date(visit.expires_at).toLocaleTimeString()}</p></div><div className={s.formRow}><button type="button" disabled={busy||!visit.visitors.some(v=>v.session_id===visit.session_id)} title={t("Waving is available when your character is visible to the host.","主人看得到你的到訪角色時，才可以揮手。")} onClick={()=>void request("wave",{session_id:visit.session_id})}><Hand size={17}/>{t("Wave hello","揮手打招呼")}</button><button type="button" onClick={()=>void leave()}><LogOut size={17}/>{t("Leave","離開")}</button></div></header>
      <VisitWorld key={visit.session_id} visit={visit} zh={zh}/>
      <p>{t("Walk with WASD / arrows or the touch pad. Tap a place to walk; drag to look, pinch or scroll to zoom. Characters are animated likenesses, not live player positions.","用 WASD／方向鍵或觸控按鈕散步。輕點目的地移動、拖曳環顧、雙指或滾輪縮放。角色是到訪化身動畫，並非即時玩家位置。")}</p>
      <div className={s.sharedCards} aria-label={t("Shared life records","分享的生活資料")}>{visit.cards.length?visit.cards.map(c=><article key={`${c.kind}:${c.id}`}><small>{c.kind.replaceAll("_"," ")}</small><h3>{c.title}</h3>{c.status&&<p>{c.status}</p>}{c.progress!==null&&<p>{c.progress}% {t("of project tasks complete","專案任務已完成")}</p>}</article>):<p>{t("Your host is sharing the garden scenery only.","主人今次只分享花園風景。")}</p>}</div>
    </>}
  </div>;
}
function VisitWorld({visit,zh}:{visit:GardenVisit;zh:boolean}){
  const t=useCallback((en:string,cn:string)=>zh?cn:en,[zh]);
  useEffect(()=>{emitOSBuddyEvent({type:"garden:enter"});return()=>emitOSBuddyEvent({type:"garden:exit"});},[]);
  const reduced=!!useReducedMotion();const stateRef=useRef(createAdventure());const drawRef=useRef<AdventureDraw|null>(null);const cameraRef=useRef<AdventureCamera>({yaw:.65,pitch:.32,distance:22,overview:false});
  const frameRef=useRef<NeighborhoodFrame>(null);const [unavailable,setUnavailable]=useState(false),[hide,setHide]=useState(false);const keys=useRef(new Set<string>());const stick=useRef({x:0,z:0});const host=useRef<HTMLDivElement>(null);
  const [now,setNow]=useState(Date.now);const atmosphere=sampleGardenAtmosphere(now,undefined,{time:"account",weather:"dynamic"});
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),30_000);return()=>clearInterval(timer);},[]);
  useEffect(()=>{stateRef.current.land=visit.estate;stateRef.current.phase="playing";frameRef.current={estate:{...visit.estate,avatar:visit.guest_avatar},visitors:visit.visitors};},[visit]);
  const ready=useCallback(()=>host.current?.focus({preventScroll:true}),[]);const fail=useCallback(()=>setUnavailable(true),[]);const model=useCallback(()=>{},[]);const target=useCallback((p:Point)=>navigateAdventure(stateRef.current,p),[]);
  useEffect(()=>{let raf=0,last=0,accumulator=0;const frame=(time:number)=>{const dt=Math.min(.05,(time-last)/1000||0);last=time;accumulator+=dt;const state=stateRef.current;if(!document.hidden){while(accumulator>=1/60){let x=Number(keys.current.has("d")||keys.current.has("arrowright"))-Number(keys.current.has("a")||keys.current.has("arrowleft"))+stick.current.x,z=Number(keys.current.has("s")||keys.current.has("arrowdown"))-Number(keys.current.has("w")||keys.current.has("arrowup"))+stick.current.z;const yaw=cameraRef.current.yaw;[x,z]=[x*Math.cos(yaw)+z*Math.sin(yaw),z*Math.cos(yaw)-x*Math.sin(yaw)];stepAdventure(state,1/60,{x,z,yaw:0,interact:false,dash:false});accumulator-=1/60;}state.events.length=0;drawRef.current?.(state,time);}else accumulator=0;raf=requestAnimationFrame(frame);};raf=requestAnimationFrame(frame);const clear=()=>{keys.current.clear();stick.current={x:0,z:0};};window.addEventListener("blur",clear);return()=>{cancelAnimationFrame(raf);window.removeEventListener("blur",clear);};},[]);
  const release=()=>{stick.current={x:0,z:0};};const press=(e:PointerEvent<HTMLButtonElement>,x:number,z:number)=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);stick.current={x,z};};
  return <div ref={host} tabIndex={0} className={s.visitScene} aria-label={t("Visit garden world","參觀花園世界")} onKeyDown={e=>{if(e.target!==e.currentTarget)return;const key=e.key.toLowerCase();if(["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright"].includes(key)){e.preventDefault();keys.current.add(key);}}} onKeyUp={e=>keys.current.delete(e.key.toLowerCase())} onBlur={()=>keys.current.clear()}>
    {!unavailable?<Scene stateRef={stateRef} drawRef={drawRef} cameraRef={cameraRef} neighborhoodRef={frameRef} active dark={false} atmosphere={atmosphere} pet="xiaoba" buddyEnabled={false} plant={visit.plant} stage={visit.stage} collection={visit.collection} decoration="none" journal={false} habit={false} reducedMotion={reduced} quality="auto" onTarget={target} onReady={ready} onUnavailable={fail} onPetModelState={model}/>:<div className={s.fallback}><h3>{t("Garden overview","花園概覽")}</h3><p>{t("3D is unavailable here. Your host's garden and shared records are listed below.","這個裝置暫時無法顯示 3D，可在這裡查看花園及分享資料。")}</p><p>{visit.plant} · {t("growth stage","生長階段")} {visit.stage}/5</p>{gardenPlots.filter(p=>visit.estate.plots.includes(p.id)).map(p=><p key={p.id}>{zh?p.zh:p.name} · {visit.estate.items.filter(i=>i.plot===p.id).map(i=>{const item=gardenCatalog.find(k=>k.id===i.kind)!;return zh?item.zh:item.name;}).join(", ")||t("A quiet open space","一片寧靜空地")}</p>)}</div>}
    <div className={s.visitTools}><button type="button" aria-label={t("Toggle controls","顯示或隱藏操作")} onClick={()=>setHide(v=>!v)}>{hide?<Eye size={18}/>:<EyeOff size={18}/>}</button>{!hide&&<><button type="button" aria-label={t("Zoom in","放大")} onClick={()=>{cameraRef.current.distance=Math.max(GARDEN_CAMERA_RANGE.min,cameraRef.current.distance-3);}}><ZoomIn size={18}/></button><button type="button" aria-label={t("Zoom out","縮小")} onClick={()=>{cameraRef.current.distance=Math.min(GARDEN_CAMERA_RANGE.max,cameraRef.current.distance+3);}}><ZoomOut size={18}/></button></>}</div>
    {!hide&&!unavailable&&<div className={s.visitControls}>{([[ArrowUp,0,-1,t("Walk forward","向前走")],[ArrowLeft,-1,0,t("Walk left","向左走")],[ArrowDown,0,1,t("Walk backward","向後走")],[ArrowRight,1,0,t("Walk right","向右走")]] as const).map(([Icon,x,z,label])=><button type="button" key={label} aria-label={label} onPointerDown={e=>press(e,x,z)} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}><Icon size={20}/></button>)}</div>}
  </div>;
}
