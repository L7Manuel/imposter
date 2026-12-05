export type AdSlotName = "start";

export interface HouseAd {
  id: string;
  slot: AdSlotName;
  title: string;
  text: string;
  active: boolean;
}

export const HOUSE_ADS: HouseAd[] = [
  {
    id: "house-start-1",
    slot: "start",
    title: "Espacio patrocinado",
    text: "Anuncia tu marca aquí",
    active: true,
  },
];

export function getActiveAd(slot: AdSlotName): HouseAd | null {
  return HOUSE_ADS.find((ad) => ad.slot === slot && ad.active) ?? null;
}
