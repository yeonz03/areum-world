import type { TownLevel } from "./townLevel";

// 단계 이름(회색 블록 → 새싹 골목 → 파스텔 이웃 → 옥상정원 → 꽃길)이 화면에서 바로 보이게 하는 값
interface Mood {
  /** 색을 빼는 정도와 회색을 섞는 정도 (0~1) */
  gray: number;
  dust: number;
  flowers: number;
  animals: number;
  litter: number;
}

export const MOOD: Readonly<Record<TownLevel, Mood>> = {
  1: { gray: 0.95, dust: 0.5, flowers: 0, animals: 0, litter: 26 },
  2: { gray: 0.6, dust: 0.2, flowers: 14, animals: 2, litter: 9 },
  3: { gray: 0.2, dust: 0, flowers: 45, animals: 5, litter: 0 },
  4: { gray: 0.06, dust: 0, flowers: 110, animals: 9, litter: 0 },
  5: { gray: 0, dust: 0, flowers: 230, animals: 14, litter: 0 },
};

const DUST = [168, 172, 176];

export function moodTone(hex: string, level: TownLevel): string {
  const { gray, dust } = MOOD[level];
  if (gray === 0) return hex;
  const rgb = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16));
  const light = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
  return `#${rgb.map((c, i) => {
    const pale = c + (light - c) * gray;
    return Math.round(pale + (DUST[i] - pale) * dust).toString(16).padStart(2, "0");
  }).join("")}`.toUpperCase();
}

export interface Spot { east: number; north: number }
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** 내 위치 둘레에 고르게 흩뿌린다(first: 가장 가까운 거리, gap: 간격, 미터). 수가 늘어도 먼저 놓은 자리는 그대로다. */
export function scatter(count: number, turn: number, blocked: (spot: Spot) => boolean, first: number, gap: number): Spot[] {
  const spots: Spot[] = [];
  for (let i = 0; spots.length < count && i < count * 5; i++) {
    const r = first + gap * Math.sqrt(i), a = turn + i * GOLDEN;
    const spot = { east: r * Math.cos(a), north: r * Math.sin(a) };
    if (!blocked(spot)) spots.push(spot);
  }
  return spots;
}
