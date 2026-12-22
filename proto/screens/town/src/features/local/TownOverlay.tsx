import { useEffect, useRef, useState } from "react";
import * as gl from "maplibre-gl";
import type { Point } from "@/domain/bins";
import { MAX_PLANTS, plantSpots, type PlantSpot } from "@/domain/townGrowth";
import type { TownLevel } from "@/domain/townLevel";
import { MOOD, scatter, type Spot } from "@/domain/townMood";
import { loadWalkRoute, walkText, type WalkRoute } from "@/domain/walkRoute";
import { colorTreeSprite, groundSprite } from "./hibits-atlas";
import { spriteScale } from "./living-actors";
import "./townOverlay.css";

// 지도(BinMap)와 3D 장면(living-actors) 위에 덧붙이는 층: 배출 1번에 나무 1그루, 수거함까지 걷는 길, 아래쪽 안내 한 줄.
const M_PER_DEG = 111_320;
const HOME_ZOOM = 16.5;
const READY_MS = 5_000;
const MAX_WAITS = 20;
const WALK = "walk-route";
const GROUND = "town-ground";
const FLOWERS = ["pink", "white", "violet"] as const;
const LITTER = ["bag", "can"] as const;

export interface TownGrowth {
  shown: number;
  gained: number;
  /** 단계가 막 올랐을 때만 */
  leveled: string | null;
  next: string;
  start: () => void;
}

export interface TownOverlayProps {
  map: gl.Map | null;
  cozy: boolean;
  level: TownLevel;
  home: Point | null;
  coarse: boolean;
  /** 위치 확인이 끝났는지(찾았거나 안 쓰기로 했거나) */
  settled: boolean;
  target: Point | null;
  /** 고른 수거함의 이름과 주의할 점 */
  place: { name: string; note?: string } | null;
  growth: TownGrowth;
  onLocate: () => void;
  /** 가장 가까운 수거함을 고른다. 고를 수거함이 없으면 버튼을 감춘다. */
  onNearest: (() => void) | null;
  onClear: () => void;
}

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function at(center: Point, { east, north }: Spot): [number, number] {
  return [center.lon + east / (M_PER_DEG * Math.cos(center.lat * Math.PI / 180)), center.lat + north / M_PER_DEG];
}

function onRoadOrRoof(map: gl.Map, center: Point) {
  const { clientWidth, clientHeight } = map.getContainer();
  return (spot: Spot) => {
    const { x, y } = map.project(at(center, spot));
    if (x < 0 || y < 0 || x > clientWidth || y > clientHeight) return false;
    return map.queryRenderedFeatures([[x - 6, y - 6], [x + 6, y + 6]])
      .some(({ layer }) => /^(road-(major|motorway)|cozy-bldg|water)/.test(layer.id));
  };
}

const planted = new Map<number, string>();
/** 원래 있던 나무와 구별되게, 같은 나무 그림에 화단과 열매를 더한다. */
async function plantedTree(color: PlantSpot["color"]): Promise<string> {
  const { urls, w, h } = colorTreeSprite(color);
  const ready = planted.get(color);
  if (ready) return ready;
  const tree = new Image();
  tree.src = urls[0];
  await tree.decode();
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h + 3;
  const pen = canvas.getContext("2d");
  if (!pen) return urls[0];
  const fill = (tone: string, x: number, y: number, width: number, height: number) => { pen.fillStyle = tone; pen.fillRect(x, y, width, height); };
  fill("#8f5f3e", 6, 30, 20, 9);
  fill("#8f5f3e", 4, 32, 24, 5);
  fill("#c48a5c", 6, 30, 20, 6);
  fill("#c48a5c", 4, 32, 24, 3);
  fill("#dda878", 8, 31, 16, 2);
  pen.drawImage(tree, 0, 0);
  for (const [x, y] of [[7, 13], [21, 6], [24, 14], [14, 17]]) {
    fill(color === 2 ? "#fff3b8" : "#f0596b", x, y, 3, 3);
    fill(color === 2 ? "#ffffff" : "#ffc2c9", x, y, 1, 1);
  }
  const url = canvas.toDataURL();
  planted.set(color, url);
  return url;
}

function plantNode(color: PlantSpot["color"], fresh: boolean) {
  const node = document.createElement("div");
  node.className = `plant${fresh ? " is-new" : ""}`;
  node.setAttribute("aria-hidden", "true");
  const tree = document.createElement("img");
  tree.width = 32;
  tree.height = 41;
  tree.alt = "";
  void plantedTree(color).then(url => { tree.src = url; });
  node.append(tree);
  if (fresh) {
    const plus = document.createElement("b");
    plus.textContent = "+1";
    node.append(plus);
  }
  return node;
}

export function TownOverlay({ map, cozy, level, home, coarse, settled, target, place, growth, onLocate, onNearest, onClear }: TownOverlayProps) {
  const { shown, gained, leveled, next, start } = growth;
  const [garden, setGarden] = useState<{ center: Point; spots: PlantSpot[]; flowers: Spot[]; litter: Spot[] } | null>(null);
  const [icon, setIcon] = useState(() => colorTreeSprite(1).urls[0]);
  useEffect(() => { void plantedTree(1).then(setIcon); }, []);
  const [walk, setWalk] = useState<WalkRoute | null>(null);
  const plants = useRef<gl.Marker[]>([]);
  const plannedFor = useRef<string | null>(null);
  const homeLat = home?.lat, homeLon = home?.lon, targetLat = target?.lat, targetLon = target?.lon;

  // 자리 잡기: 위치가 정해지고 지도가 다 그려진 뒤, 큰길과 건물을 피해서
  useEffect(() => {
    const place = `${homeLat},${homeLon}`;
    // 한번 심은 자리는 내 위치가 바뀌기 전까지 그대로 둔다
    if (!map || !cozy || !settled || plannedFor.current === place) return;
    let done = false;
    let waits = 0;
    const plan = () => {
      if (done) return;
      // 길과 건물을 다 받기 전에 정하면 큰길 위에 심게 된다. 느린 연결에서는 더 기다린다
      if (!map.areTilesLoaded() && waits++ < MAX_WAITS) { timer = setTimeout(plan, 1_000); return; }
      done = true;
      plannedFor.current = place;
      const here = map.getCenter();
      const center = homeLat !== undefined && homeLon !== undefined ? { lat: homeLat, lon: homeLon } : { lat: here.lat, lon: here.lng };
      const blocked = onRoadOrRoof(map, center);
      setGarden({ center, spots: plantSpots(MAX_PLANTS, blocked), flowers: scatter(MOOD[5].flowers, 1, blocked, 12, 8.5), litter: scatter(MOOD[1].litter, 4, blocked, 16, 13) });
      start();
    };
    let timer = setTimeout(plan, READY_MS);
    map.once("idle", plan);
    map.triggerRepaint();
    return () => { done = true; map.off("idle", plan); clearTimeout(timer); };
  }, [map, cozy, settled, homeLat, homeLon, start]);

  useEffect(() => {
    if (!map || !garden || !cozy) return;
    return () => {
      for (const plant of plants.current) plant.remove();
      plants.current = [];
    };
  }, [map, garden, cozy]);

  useEffect(() => {
    if (!map || !garden || !cozy) return;
    const list = plants.current;
    const want = Math.min(shown, garden.spots.length);
    while (list.length > want) list.pop()?.remove();
    while (list.length < want) {
      const spot = garden.spots[list.length];
      const node = plantNode(spot.color, list.length >= shown - gained);
      // 앞에 있는 나무가 뒤 나무를 가리도록
      node.style.zIndex = String(Math.min(55, Math.max(5, 30 - Math.round(spot.north / 6))));
      list.push(new gl.Marker({ element: node, anchor: "bottom" }).setLngLat(at(garden.center, spot)).addTo(map));
    }
  }, [map, garden, cozy, shown, gained]);

  // 단계만큼 꽃을 놓고, 낮은 단계에는 쓰레기를 놓는다
  useEffect(() => {
    if (!map || !garden || !cozy) return;
    const put = (spots: Spot[], count: number, kinds: readonly string[]) => spots.slice(0, count).map((spot, i) => ({
      type: "Feature" as const, properties: { icon: `${GROUND}-${kinds[i % kinds.length]}` },
      geometry: { type: "Point" as const, coordinates: at(garden.center, spot) },
    }));
    const data = { type: "FeatureCollection" as const, features: [
      ...put(garden.flowers, MOOD[level].flowers, level === 2 ? ["sprout"] : FLOWERS), ...put(garden.litter, MOOD[level].litter, LITTER),
    ] };
    const draw = () => {
      const source = map.getSource<gl.GeoJSONSource>(GROUND);
      if (source) { source.setData(data); return; }
      try {
        for (const kind of [...FLOWERS, "sprout", ...LITTER] as const) if (!map.hasImage(`${GROUND}-${kind}`)) map.addImage(`${GROUND}-${kind}`, groundSprite(kind));
        map.addSource(GROUND, { type: "geojson", data });
      } catch { return; } // 지도 모양을 바꾸는 중이면 style.load에서 다시 그린다
      map.addLayer({
        id: GROUND, type: "symbol", source: GROUND, minzoom: 15.2,
        layout: {
          "icon-image": ["get", "icon"], "icon-anchor": "bottom", "icon-allow-overlap": true, "icon-ignore-placement": true,
          "icon-size": ["interpolate", ["exponential", 2], ["zoom"], 15, 0.35, 16.5, 1, 18, 2.83],
        },
      }, map.getLayer("dropoff-cluster") ? "dropoff-cluster" : undefined);
    };
    draw();
    map.on("style.load", draw);
    return () => { map.off("style.load", draw); };
  }, [map, garden, cozy, level]);

  useEffect(() => {
    if (!map) return;
    const box = map.getContainer();
    const size = () => {
      const zoom = map.getZoom();
      box.style.setProperty("--plant", String(zoom < 15.2 ? 0 : spriteScale(zoom)));
    };
    size();
    map.on("zoom", size);
    return () => { map.off("zoom", size); };
  }, [map]);

  useEffect(() => {
    setWalk(null);
    if (homeLat === undefined || homeLon === undefined || targetLat === undefined || targetLon === undefined) return;
    const ctrl = new AbortController();
    loadWalkRoute({ lat: homeLat, lon: homeLon }, { lat: targetLat, lon: targetLon }, ctrl.signal).then(setWalk, () => undefined);
    return () => ctrl.abort();
  }, [homeLat, homeLon, targetLat, targetLon]);

  useEffect(() => {
    if (!map || !walk) return;
    const draw = () => {
      if (map.getSource(WALK)) return;
      try {
        map.addSource(WALK, { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: walk.line } } });
      } catch { return; } // 지도 모양을 바꾸는 중이면 style.load에서 다시 그린다
      const under = map.getLayer("dropoff-cluster") ? "dropoff-cluster" : undefined;
      const layout = { "line-cap": "butt", "line-join": "round" } as const;
      map.addLayer({ id: `${WALK}-edge`, type: "line", source: WALK, layout, paint: { "line-color": "#2b2b3a", "line-width": 11 } }, under);
      map.addLayer({ id: `${WALK}-fill`, type: "line", source: WALK, layout, paint: { "line-color": "#ffd25e", "line-width": 6 } }, under);
      map.addLayer({ id: `${WALK}-dots`, type: "line", source: WALK, layout, paint: { "line-color": "#2b2b3a", "line-width": 2, "line-dasharray": walk.straight ? [2, 2] : [3, 5] } }, under);
    };
    draw();
    map.on("style.load", draw);
    const goal = document.createElement("div");
    goal.className = "walk-goal";
    goal.textContent = "도착";
    const flag = new gl.Marker({ element: goal, anchor: "bottom", offset: [0, -10] }).setLngLat(walk.line[walk.line.length - 1]).addTo(map);
    const box = new gl.LngLatBounds();
    for (const point of walk.line) box.extend(point);
    map.fitBounds(box, {
      padding: { top: 76, bottom: 104, left: 44, right: 72 }, maxZoom: 17, duration: still() ? 0 : 700,
      pitch: map.getPitch(), bearing: map.getBearing(),
    });
    return () => {
      map.off("style.load", draw);
      flag.remove();
      if (!map.style) return;
      for (const part of ["dots", "fill", "edge"]) if (map.getLayer(`${WALK}-${part}`)) map.removeLayer(`${WALK}-${part}`);
      if (map.getSource(WALK)) map.removeSource(WALK);
    };
  }, [map, walk]);

  function close() {
    onClear();
    if (map && home) map.easeTo({ center: [home.lon, home.lat], zoom: cozy ? HOME_ZOOM : 15.5, duration: still() ? 0 : 500 });
  }

  if (target) return (
    <div className="town-strip" role="status">
      {!home ? <>
        <span>내 위치를 찾으면 걸어가는 길을 보여 드려요.</span>
        <button type="button" className="btn pri" onClick={onLocate}>내 위치 찾기</button>
      </> : <>
        <span>{walk ? <>
          <b>{walkText(walk)}</b>
          <small>{place?.name}</small>
          {place?.note && <small>{place.note}</small>}
          {(walk.straight || coarse) && <small>{walk.straight ? "길 정보를 불러오지 못했어요." : "대략 위치에서 잰 길이에요."}</small>}
        </>
          : "걸어가는 길을 찾고 있어요."}</span>
        <button type="button" className="btn" onClick={close}>길 닫기</button>
      </>}
    </div>
  );
  if (!cozy) return onNearest && (
    <div className="town-strip">
      <span>가까운 수거함까지 걸어가는 길을 볼 수 있어요.</span>
      <button type="button" className="btn" onClick={onNearest}>가까운 수거함</button>
    </div>
  );
  if (!garden) return null;
  const trees = Math.min(shown, MAX_PLANTS);
  return (
    <div className={`town-strip${gained > 0 ? " is-news" : ""}`} role="status">
      <img src={icon} alt="" width="32" height="41" />
      <span>
        <b>{gained > 0 ? leveled ?? `나무 ${gained}그루가 자랐어요!` : trees ? `내가 키운 나무 ${trees}그루` : "첫 배출을 하면 나무가 자라요"}</b>
        <small>{gained > 0 ? `분리배출 ${gained}번 덕분이에요.` : next}</small>
      </span>
      {onNearest && gained === 0 && <button type="button" className="btn" onClick={onNearest}>가까운 수거함</button>}
    </div>
  );
}
