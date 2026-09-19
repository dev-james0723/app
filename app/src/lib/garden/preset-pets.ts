export const GARDEN_PRESET_PETS = [
  { id: "mint-bunny", name: "Mochi", nameZh: "麻糬", kind: "Mint bunny", kindZh: "薄荷兔", description: "A curious little hop beside every new beginning.", descriptionZh: "陪你跳向每一個新開始。", color: "#dfe9df" },
  { id: "cream-cat", name: "Biscuit", nameZh: "奶油餅", kind: "Cream cat", kindZh: "奶油貓", description: "A warm, unhurried friend for your quiet afternoons.", descriptionZh: "暖暖地陪你度過悠閒午後。", color: "#efe1ce" },
  { id: "honey-shiba", name: "Miso", nameZh: "味噌", kind: "Honey shiba", kindZh: "蜂蜜柴犬", description: "Always ready for a walk and one more discovery.", descriptionZh: "隨時陪你散步，發現新的小驚喜。", color: "#e9dec9" },
  { id: "pond-capybara", name: "Pebble", nameZh: "小石", kind: "Pond capybara", kindZh: "池畔水豚", description: "Slow steps, a lily bud, and room to breathe.", descriptionZh: "帶著小花苞，慢慢走、好好呼吸。", color: "#e0e5d2" },
  { id: "cloud-fox", name: "Nimbus", nameZh: "雲朵", kind: "Cloud fox", kindZh: "雲狐", description: "A soft silver tail to follow beyond the clouds.", descriptionZh: "蓬鬆銀尾，陪你走到雲的另一邊。", color: "#e1e5ee" },
] as const;
export type GardenPresetId = (typeof GARDEN_PRESET_PETS)[number]["id"];
export type GardenPresetChoice = `preset:${GardenPresetId}`;
export function findGardenPreset(choice: unknown) {
  return GARDEN_PRESET_PETS.find((pet) => `preset:${pet.id}` === choice);
}
export const gardenPresetModel = (id: GardenPresetId) => `/garden/pets/${id}.glb`;
