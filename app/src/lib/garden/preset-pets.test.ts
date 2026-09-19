import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { GARDEN_PRESET_PETS, findGardenPreset } from "./preset-pets";
import { normalizeGardenPresentation } from "./presentation";
import { validateGardenPetGlb } from "./pets";

describe("shipped garden companion assets", () => {
  it("loads all five standalone models within the mobile import budget, with working animation targets", () => {
    expect(GARDEN_PRESET_PETS).toHaveLength(5);
    for (const pet of GARDEN_PRESET_PETS) {
      const bytes = readFileSync(path.join(process.cwd(), "public/garden/pets", `${pet.id}.glb`));
      expect(() => validateGardenPetGlb(bytes)).not.toThrow();
      expect(bytes.length).toBeLessThan(2_000_000);
      const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
      expect(doc.animations.map((a: { name: string }) => a.name)).toEqual(["idle", "walk"]);
      for (const clip of doc.animations) {
        expect(clip.channels.length).toBeGreaterThan(1);
        for (const channel of clip.channels) expect(doc.nodes[channel.target.node]).toBeDefined();
      }
      expect(readFileSync(path.join(process.cwd(), "public/garden/pets", `${pet.id}.png`)).length).toBeGreaterThan(1000);
    }
  });
  it("restores each selected preset and rejects an unknown model path", () => {
    for (const pet of GARDEN_PRESET_PETS) {
      const choice = `preset:${pet.id}`;
      expect(normalizeGardenPresentation(JSON.parse(JSON.stringify({ pet: choice }))).pet).toBe(choice);
      expect(findGardenPreset(choice)?.id).toBe(pet.id);
    }
    expect(normalizeGardenPresentation({ pet: "preset:../../external.glb" }).pet).toBe("account");
  });
});
