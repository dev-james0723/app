"use client";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useState } from "react";
import { useGardenPresentation } from "@/hooks/use-garden-presentation";
import { GARDEN_PRESET_PETS, gardenPresetModel, type GardenPresetId } from "@/lib/garden/preset-pets";
import styles from "./garden-adventure.module.css";
const Preview = dynamic(() => import("./GardenPetPreview").then(m => m.GardenPetPreview), { ssr: false });

export function GardenPresetPets({ userId, zh }: { userId: string; zh: boolean }) {
  const { presentation, update } = useGardenPresentation(userId);
  const [preview, setPreview] = useState<GardenPresetId | null>(null);
  const pet = GARDEN_PRESET_PETS.find(p => p.id === preview);
  return <section className={styles.presetLibrary} aria-label={zh ? "五位花園夥伴" : "Five garden companions"}>
    <div className={styles.presetHeading}><h3>{zh ? "遇見你的花園夥伴" : "Meet your garden companion"}</h3><span>{zh ? "5 位 3D 夥伴" : "5 companions in 3D"}</span></div>
    <p>{zh ? "每位夥伴都會在花園裡陪你散步。先轉一轉看看，再選一位一起出發。" : "A little company for your garden walks. Take a closer look, then choose a friend to bring along."}</p>
    <div className={styles.presetGrid}>
      {GARDEN_PRESET_PETS.map(p => {
        const selected = presentation.pet === `preset:${p.id}` && presentation.buddyVisible;
        const name = zh ? p.nameZh : p.name;
        return <article key={p.id} className={styles.presetCard} data-selected={selected} style={{ background: p.color }}>
          <button type="button" className={styles.presetPortrait} aria-label={zh ? `預覽 ${name} 的 3D 模型` : `Preview ${name} in 3D`} aria-expanded={preview === p.id} onClick={() => setPreview(preview === p.id ? null : p.id)}>
            <Image src={`/garden/pets/${p.id}.png`} alt={zh ? p.kindZh : p.kind} width={320} height={300} />
            <span>{zh ? "旋轉 3D" : "Explore 3D"}</span>
          </button>
          <div className={styles.presetCopy}><strong>{name}</strong><small>{zh ? p.kindZh : p.kind}</small><p>{zh ? p.descriptionZh : p.description}</p>
            <button type="button" aria-pressed={selected} onClick={() => update({ pet: `preset:${p.id}`, buddyVisible: true })}>{selected ? (zh ? "✓ 正在陪伴你" : "✓ Your companion") : (zh ? "一起出發" : "Bring along")}</button>
          </div>
        </article>;
      })}
    </div>
    {pet && <div className={styles.presetPreview} key={pet.id}><div><strong>{zh ? pet.nameZh : pet.name}</strong><button type="button" onClick={() => setPreview(null)}>{zh ? "關閉預覽" : "Close preview"}</button></div><Preview url={gardenPresetModel(pet.id)} name={zh ? pet.nameZh : pet.name} zh={zh} /><p>{zh ? "拖曳或按左右鍵旋轉模型。" : "Drag or use the arrow keys to turn your companion."}</p></div>}
  </section>;
}
