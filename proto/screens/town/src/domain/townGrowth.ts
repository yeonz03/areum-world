// 배출 1번에 나무 1그루. 마을 단계(Lv.1~5)는 townLevel.ts가 정하고, 여기서는 단계 사이에 자라는 만큼만 센다.
export const SEEN_KEY = "aw.town.seen";
export const MAX_PLANTS = 60;
const STEPS = 6;
const FIRST_M = 22;
const SPREAD_M = 17;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

export interface PlantSpot { east: number; north: number; color: 0 | 1 | 2 | 3 }

/** 내 위치를 가운데 두고 해바라기 씨처럼 바깥으로 심는다. 수가 늘어도 먼저 심은 자리는 그대로다. */
export function plantSpots(count: number, blocked: (spot: PlantSpot) => boolean = () => false): PlantSpot[] {
  const want = Math.min(MAX_PLANTS, Math.max(0, Math.floor(count)));
  const spots: PlantSpot[] = [];
  for (let i = 0; spots.length < want && i < MAX_PLANTS * 4; i++) {
    const r = FIRST_M + SPREAD_M * Math.sqrt(i);
    const spot = { east: r * Math.cos(i * GOLDEN), north: r * Math.sin(i * GOLDEN), color: (i % 4) as PlantSpot["color"] };
    if (!blocked(spot)) spots.push(spot);
  }
  return spots;
}

/** 지난번에 본 배출 수. 기록이 줄었으면(되돌리기·데이터 지우기) 지금 수에 맞춘다. */
export function seenFrom(raw: string | null, disposals: number): number {
  return raw && /^\d+$/.test(raw) ? Math.min(Number(raw), disposals) : 0;
}

export function growStep(shown: number, to: number, total: number): number {
  return Math.min(to, shown + Math.max(1, Math.ceil(total / STEPS)));
}
