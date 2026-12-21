export type TownLevel = 1 | 2 | 3 | 4 | 5;

export interface TownLevelMeta {
  level: TownLevel;
  title: string;
  shortLabel: string;
  description: string;
  minDisposals: number;
  nextMinDisposals: number | null;
  progressPct: number;
  cleanlinessPct: number;
}

export const TOWN_LEVEL_THRESHOLDS = [
  { level: 1, minDisposals: 0, title: "회색 블록 동네", shortLabel: "회색 블록", description: "첫 분리배출로 골목을 가꿔 보세요." },
  { level: 2, minDisposals: 1, title: "새싹 골목 동네", shortLabel: "새싹 골목", description: "골목에 작은 새싹이 돋았어요." },
  { level: 3, minDisposals: 5, title: "파스텔 이웃 동네", shortLabel: "파스텔 이웃", description: "이웃집에 고운 빛깔이 번졌어요." },
  { level: 4, minDisposals: 15, title: "옥상정원 순환 동네", shortLabel: "옥상정원", description: "옥상마다 푸른 정원이 자라요." },
  { level: 5, minDisposals: 30, title: "꽃길 완전체 동네", shortLabel: "꽃길", description: "온 동네에 꽃길이 이어졌어요." },
] as const;

function count(disposals: number) {
  return Number.isFinite(disposals) ? Math.max(0, Math.floor(disposals)) : 0;
}

export function getTownLevelMeta(level: TownLevel, disposals?: number): TownLevelMeta {
  const current = TOWN_LEVEL_THRESHOLDS[level - 1];
  const nextMinDisposals = TOWN_LEVEL_THRESHOLDS.at(level)?.minDisposals ?? null;
  const completed = count(disposals ?? current.minDisposals) - current.minDisposals;
  const progress = nextMinDisposals === null ? 1 :
    Math.min(1, Math.max(0, completed / (nextMinDisposals - current.minDisposals)));
  const cleanliness = level === 5 ? 1 : (level - 1 + progress) / (TOWN_LEVEL_THRESHOLDS.length - 1);
  return { ...current, nextMinDisposals, progressPct: Math.round(progress * 100), cleanlinessPct: Math.round(cleanliness * 100) };
}

export function computeTownLevel(disposals: number): TownLevelMeta {
  const n = count(disposals);
  let level: TownLevel = 1;
  for (const threshold of TOWN_LEVEL_THRESHOLDS) {
    if (n < threshold.minDisposals) break;
    level = threshold.level;
  }
  return getTownLevelMeta(level, n);
}

// JUSO 2015 municipal polygon centroids (southkorea/seoul-maps), with office locations from the local Seoul datasets and Dobong GIS.
export const DISTRICT_CENTERS: Readonly<Record<string, { lat: number; lon: number }>> = {
  jongno: { lat: 37.594922, lon: 126.977336 },
  jung: { lat: 37.56412, lon: 126.99801 },
  yongsan: { lat: 37.532452, lon: 126.990479 },
  seongdong: { lat: 37.551034, lon: 127.041076 },
  gwangjin: { lat: 37.546712, lon: 127.085762 },
  dongdaemun: { lat: 37.581961, lon: 127.054865 },
  jungnang: { lat: 37.59781, lon: 127.092897 },
  seongbuk: { lat: 37.589456, lon: 127.01685 },
  gangbuk: { lat: 37.643464, lon: 127.011206 },
  dobong: { lat: 37.6687, lon: 127.0472 },
  nowon: { lat: 37.652573, lon: 127.075065 },
  eunpyeong: { lat: 37.602454, lon: 126.928821 },
  seodaemun: { lat: 37.577704, lon: 126.939064 },
  mapo: { lat: 37.55942, lon: 126.908119 },
  yangcheon: { lat: 37.524795, lon: 126.855496 },
  gangseo: { lat: 37.561243, lon: 126.822821 },
  guro: { lat: 37.494411, lon: 126.856318 },
  geumcheon: { lat: 37.460576, lon: 126.900835 },
  yeongdeungpo: { lat: 37.522403, lon: 126.910263 },
  dongjak: { lat: 37.498883, lon: 126.951656 },
  gwanak: { lat: 37.4784, lon: 126.9516 },
  seocho: { lat: 37.483625, lon: 127.032683 },
  gangnam: { lat: 37.5172, lon: 127.0473 },
  songpa: { lat: 37.50564, lon: 127.115351 },
  gangdong: { lat: 37.550466, lon: 127.147037 },
};

export function getDistrictCenter(districtId: string | null): { lat: number; lon: number } {
  return DISTRICT_CENTERS[districtId && Object.hasOwn(DISTRICT_CENTERS, districtId) ? districtId : "gwanak"];
}
