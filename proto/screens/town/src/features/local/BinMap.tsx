import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import * as gl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { createPortal } from "react-dom";
import { DROPOFF_KIND_META, type BinPosition, type OfficialMarker, type Point } from "@/domain/bins";
import { metersBetween, type MergedDropoff } from "@/domain/binMarkers";
import type { TownLevel } from "@/domain/townLevel";
import { destroyLivingActors, initLivingActors, setActorBins, setActorsLevel, setActorsVisible } from "./living-actors";
import { buildCozy3DStyle, type MapViewMode } from "./cozy3dStyle";
import { buildCozyDecorData } from "./cozy3dDecor";
import { applyMapDiorama } from "./map-diorama-style";
import { buildCleanVectorStyle, buildWalkingHaloGeoJson } from "./mapStyles";
import { BinBadge, ROAD_NOTICE, STATION_NOTICE } from "./BinBadge";
import { TownOverlay, type TownGrowth } from "./TownOverlay";

const CLUSTER_RADIUS_PX = 48;
export type { MapViewMode } from "./cozy3dStyle";

function kindLabel(kind: string) {
  if (kind === "cigarette") return "담배꽁초";
  return kind in DROPOFF_KIND_META ? DROPOFF_KIND_META[kind as keyof typeof DROPOFF_KIND_META].short : kind;
}

function addBox(map: gl.Map, id: string, size: number) {
  const theme = getComputedStyle(map.getContainer());
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = theme.getPropertyValue("--ol");
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = theme.getPropertyValue("--yellow");
  ctx.fillRect(3, 3, size - 6, size - 6);
  map.addImage(id, ctx.getImageData(0, 0, size, size), { pixelRatio: 1 });
}

gl.setWorkerUrl(workerUrl);
const DISTRICT_ZOOM = 14;
const STREET_ZOOM = 15;
export interface BinMapProps {
  position: BinPosition | null;
  defaultCenter: Point;
  markers: MergedDropoff[];
  editing: boolean;
  official: OfficialMarker | null;
  viewMode: MapViewMode;
  activeLevel: TownLevel;
  realLevel: TownLevel;
  previewLevel: TownLevel | null;
  onPick: (point: Point) => void;
  onToggleViewMode: () => void;
  onSelectPreviewLevel: (level: TownLevel | null) => void;
  onOpenAtlas: () => void;
  onOpenHelp: () => void;
  coarse: boolean;
  settled: boolean;
  growth: TownGrowth;
  onLocate: () => void;
  onClearOfficial: () => void;
}

function styleFor({ position, defaultCenter, viewMode, activeLevel }: BinMapProps) {
  const { lat, lon } = position ?? defaultCenter;
  const accuracy = position && position.source !== "manual" ? position.accuracyMeters : 0;
  return viewMode === "cozy3d"
    ? buildCozy3DStyle(activeLevel, lat, lon, accuracy, "NanumSquareNeo")
    : buildCleanVectorStyle("minimal", "minimal", lat, lon, accuracy, "NanumSquareNeo");
}

function camera(cozy: boolean, zoom: number) {
  return cozy ? { pitch: 52, bearing: -18, zoom }
    : { pitch: 0, bearing: 0, zoom: Math.min(zoom, 15.5) };
}

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function nearbyBins(map: gl.Map, markers: readonly MergedDropoff[]) {
  const here = map.getCenter();
  return [...markers].sort((a, b) => {
    const da = (a.lon - here.lng) ** 2 + (a.lat - here.lat) ** 2;
    const db = (b.lon - here.lng) ** 2 + (b.lat - here.lat) ** 2;
    return da - db;
  }).slice(0, 4).map((m) => ({
    id: `${m.lat.toFixed(5)},${m.lon.toFixed(5)}`, lng: m.lon, lat: m.lat,
  }));
}

function updateDecor(map: gl.Map, { markers, activeLevel }: BinMapProps) {
  const points = map.getSource<gl.GeoJSONSource>("cozy-decor-points");
  const flows = map.getSource<gl.GeoJSONSource>("cozy-flow-lines");
  if (!points || !flows) return;
  const center = map.getCenter();
  const bounds = map.getBounds();
  const data = buildCozyDecorData(markers.filter(m => bounds.contains([m.lon, m.lat])),
    { lat: center.lat, lon: center.lng }, activeLevel);
  points.setData({ type: "FeatureCollection", features: [] });
  flows.setData(data.flows);
}

function burst(layer: HTMLDivElement, point: gl.Point) {
  if (reducedMotion()) return;
  for (let i = 0; i < 10; i++) {
    const petal = document.createElement("span");
    petal.className = "map-petal";
    petal.style.left = `${point.x}px`;
    petal.style.top = `${point.y - 10}px`;
    petal.style.animation = "none";
    layer.append(petal);
    const dx = (i - 4.5) * 10;
    const animation = petal.animate([
      { transform: "translate(0, 0)", opacity: 1 },
      { transform: `translate(${dx}px, -${36 + (i % 3) * 12}px) rotate(100deg)`, offset: 0.55 },
      { transform: `translate(${dx * 1.3}px, -16px) rotate(200deg)`, opacity: 0 },
    ], { duration: 650, easing: "ease-out" });
    animation.onfinish = () => petal.remove();
  }
}

const icons = {
  cube: "M8 1 1 4v8l7 3 7-3V4ZM1 4l7 3 7-3M8 7v8",
  map: "M1 3l5-2 4 2 5-2v12l-5 2-4-2-5 2ZM6 1v12M10 3v12",
  book: "M1 2h5v1h4V2h5v11h-5v1H6v-1H1ZM8 3v11",
  help: "M4 1h8v2h2v10h-2v2H4v-2H2V3h2ZM6 6V5h4v3H8v2M8 11v2",
};

function Icon({ name }: { name: keyof typeof icons }) {
  return <svg width="24" height="24" viewBox="0 0 16 16" fill="none" stroke="currentColor"
    strokeWidth="1.5" shapeRendering="crispEdges" aria-hidden="true"><path d={icons[name]} /></svg>;
}

function Controls({ viewMode, activeLevel, previewLevel, onToggleViewMode,
  onOpenAtlas, onOpenHelp, onSelectPreviewLevel }: BinMapProps) {
  const cozy = viewMode === "cozy3d";
  return <>
    <div className="map-overlay-top">
      <button type="button" className={`map-mode-btn${cozy ? " on" : ""}`} aria-pressed={cozy} onClick={onToggleViewMode}>
        <Icon name={cozy ? "map" : "cube"} />{cozy ? "기본 지도" : "3D 우리 동네"}
      </button>
      <div className="map-icon-group">
        {previewLevel !== null && (
          <button type="button" className="preview-badge" onClick={() => onSelectPreviewLevel(null)}>
            미리보기 Lv.{activeLevel} ×
          </button>
        )}
        <button type="button" className="map-icon-btn" aria-label="도감" onClick={onOpenAtlas}><Icon name="book" /></button>
        <button type="button" className="map-icon-btn" aria-label="도움말" onClick={onOpenHelp}><Icon name="help" /></button>
      </div>
    </div>
  </>;
}

export default function BinMap(props: BinMapProps) {
  const { position, defaultCenter, markers, editing, official, viewMode, activeLevel } = props;
  const { lat, lon } = position ?? defaultCenter;
  const petals = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const currentMode = useRef(viewMode);
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<gl.Map | null>(null);
  const [map, setMap] = useState<gl.Map | null>(null);
  const [error, setError] = useState(false);
  const [wide, setWide] = useState(false);
  const [selected, setSelected] = useState<number>();
  const [content] = useState(() => document.createElement("div"));
  const picked = selected !== undefined ? markers[selected] : undefined;
  const focused = official ?? (!editing && picked ? picked : null);
  const collection = useMemo(() => ({
    type: "FeatureCollection" as const,
    features: markers.map((marker, index) => ({
      type: "Feature" as const,
      properties: { i: index },
      geometry: { type: "Point" as const, coordinates: [marker.lon, marker.lat] as [number, number] },
    })),
  }), [markers]);
  const latest = useRef({ ...props, collection });
  useEffect(() => { latest.current = { ...props, collection }; });

  useEffect(() => {
    if (!host.current) return;
    try {
      const initial = latest.current;
      const center = initial.position ?? initial.defaultCenter;
      const map = new gl.Map({
        container: host.current,
        style: styleFor(initial),
        center: [center.lon, center.lat],
        attributionControl: false,
        ...camera(initial.viewMode === "cozy3d", initial.viewMode === "cozy3d" ? 16.5 : (initial.position ? STREET_ZOOM : DISTRICT_ZOOM)),
      });
      mapRef.current = map;
      setMap(map);
      if (stageRef.current) initLivingActors(map, stageRef.current);
      map.on("error", () => setError(true));
      map.addControl(new gl.NavigationControl({ showCompass: false }));
      return () => {
        destroyLivingActors();
        mapRef.current = null;
        setMap(null);
        map.remove();
      };
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const accuracy = position && position.source !== "manual" ? position.accuracyMeters : 0;
    const target = official ?? { lat, lon };
    const cozyNow = latest.current.viewMode === "cozy3d";
    const zoom = cozyNow ? 16.5 : (position || official ? STREET_ZOOM : DISTRICT_ZOOM);
    map.jumpTo({ center: [target.lon, target.lat], zoom: camera(cozyNow, zoom).zoom });
    if (official) host.current?.scrollIntoView({ block: "center" });
    const update = () => {
      map.getSource<gl.GeoJSONSource>("walking-halo")?.setData(buildWalkingHaloGeoJson(lat, lon, accuracy));
    };
    if (map.getSource("walking-halo")) update();
    else map.once("style.load", update);
    if (!position) return () => { map.off("style.load", update); };
    const marker = new gl.Marker({ draggable: true }).setLngLat([lon, lat]).addTo(map);
    marker.getElement().title = "기준 위치를 끌어서 옮겨 주세요.";
    marker.on("dragend", () => {
      const point = marker.getLngLat().wrap();
      latest.current.onPick({ lat: point.lat, lon: point.lng });
    });
    return () => {
      map.off("style.load", update);
      marker.remove();
    };
  }, [lat, lon, position, official]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || viewMode === currentMode.current) return;
    currentMode.current = viewMode;
    const cozy = viewMode === "cozy3d";
    const nearest = cozy ? nearbyBins(map, latest.current.markers)[0] : undefined;
    const me = latest.current.position;
    const target = {
      center: me ? [me.lon, me.lat] as [number, number] : nearest ? [nearest.lng, nearest.lat] as [number, number] : map.getCenter(),
      ...camera(cozy, cozy ? 16.5 : map.getZoom()),
    };
    map.setStyle(styleFor(latest.current), { diff: false });
    if (reducedMotion()) map.jumpTo(target);
    else map.easeTo(target);
  }, [viewMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focused) return;
    const popup = new gl.Popup({ closeButton: !official, closeOnClick: !official })
      .setLngLat([focused.lon, focused.lat]).setDOMContent(content).addTo(map);
    const clear = () => setSelected(undefined);
    popup.on("close", clear);
    return () => { popup.off("close", clear); popup.remove(); };
  }, [focused, content, official]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !editing) return;
    const choose = (event: gl.MapMouseEvent) => {
      const point = event.lngLat.wrap();
      latest.current.onPick({ lat: point.lat, lon: point.lng });
    };
    map.on("click", choose);
    return () => { map.off("click", choose); };
  }, [editing]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const setup = () => {
      if (latest.current.viewMode === "cozy3d") {
        applyMapDiorama(map, latest.current.activeLevel);
        updateDecor(map, latest.current);
      }
      if (map.getSource("dropoffs")) return;
      addBox(map, "bin-box", 16);
      addBox(map, "cluster-box", 36);
      map.addSource("dropoffs", {
        type: "geojson", data: latest.current.collection, cluster: true, clusterRadius: CLUSTER_RADIUS_PX, clusterMaxZoom: 16,
      });
      map.addLayer({
        id: "dropoff-cluster",
        type: "symbol",
        source: "dropoffs",
        filter: ["has", "point_count"],
        layout: {
          "icon-image": "cluster-box",
          "icon-allow-overlap": true,
          "text-field": ["get", "point_count_abbreviated"],
          "text-font": ["NanumSquareNeo"],
          "text-size": 12,
          "text-allow-overlap": true,
        },
        paint: { "text-color": "#2b2b3a" },
      });
      map.addLayer({
        id: "dropoff-point",
        type: "symbol",
        source: "dropoffs",
        filter: ["!", ["has", "point_count"]],
        layout: { "icon-image": "bin-box", "icon-allow-overlap": true },
      });
    };
    const bindEvents = () => {
      const openPoint = (event: gl.MapLayerMouseEvent) => {
        if (latest.current.editing || latest.current.official) return;
        const index = Number(event.features?.[0]?.properties?.i);
        if (!Number.isInteger(index)) return;
        setSelected(index);
        if (petals.current && latest.current.viewMode === "cozy3d" && latest.current.activeLevel === 5) {
          burst(petals.current, event.point);
        }
      };
      const openCluster = (event: gl.MapLayerMouseEvent) => {
        const feature = event.features?.[0];
        const clusterId = Number(feature?.properties?.cluster_id);
        const source = map.getSource<gl.GeoJSONSource>("dropoffs");
        if (!source || !feature || feature.geometry.type !== "Point" || !Number.isInteger(clusterId)) return;
        const center = feature.geometry.coordinates as [number, number];
        void source.getClusterExpansionZoom(clusterId).then(zoom => {
          if (mapRef.current !== map || source !== map.getSource("dropoffs")) return;
          if (reducedMotion()) map.jumpTo({ center, zoom });
          else map.easeTo({ center, zoom });
        });
      };
      const point = () => { map.getCanvas().style.cursor = "pointer"; };
      const leave = () => { map.getCanvas().style.cursor = ""; };
      for (const id of ["dropoff-cluster", "dropoff-point"]) {
        map.on("mouseenter", id, point);
        map.on("mouseleave", id, leave);
      }
      map.on("click", "dropoff-point", openPoint);
      map.on("click", "dropoff-cluster", openCluster);
    };
    bindEvents();
    map.on("style.load", setup);
    const watchZoom = () => {
      const next = latest.current.viewMode === "cozy3d" && map.getZoom() < 16;
      setWide(prev => prev === next ? prev : next);
    };
    map.on("zoom", watchZoom);
    map.on("moveend", () => {
      watchZoom();
      if (latest.current.viewMode !== "cozy3d") return;
      updateDecor(map, latest.current);
      setActorBins(nearbyBins(map, latest.current.markers));
    });
    if (map.isStyleLoaded()) setup();
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getSource<gl.GeoJSONSource>("dropoffs")?.setData(collection);
  }, [collection]);

  useEffect(() => {
    const map = mapRef.current;
    const cozy = viewMode === "cozy3d";
    setActorsVisible(cozy);
    setActorsLevel(activeLevel);
    if (!map) return;
    setActorBins(nearbyBins(map, markers));
    if (!cozy) return;
    applyMapDiorama(map, activeLevel);
    const nearest = nearbyBins(map, markers)[0];
    if (!nearest || latest.current.position || map.getBounds().contains([nearest.lng, nearest.lat])) return;
    const zoom = map.getZoom() < 16 ? 16.5 : map.getZoom();
    const target = { center: [nearest.lng, nearest.lat] as [number, number], ...camera(true, zoom) };
    if (reducedMotion()) map.jumpTo(target);
    else map.easeTo(target);
  }, [viewMode, activeLevel, markers]);

  useEffect(() => {
    const map = mapRef.current;
    if (map && viewMode === "cozy3d") updateDecor(map, latest.current);
  }, [markers, activeLevel, viewMode]);

  // 3D의 수거 정류장 그림은 지도 위에 떠 있어서, 누르면 그 자리의 수거함을 고른 것으로 친다.
  function pickStation(event: MouseEvent) {
    const station = (event.target as Element).closest('button[aria-label="여기가 수거 정류장이야."]');
    const map = mapRef.current;
    if (!station || !map || editing || official) return;
    const box = station.getBoundingClientRect(), frame = map.getContainer().getBoundingClientRect();
    const spot = map.unproject([box.left + box.width / 2 - frame.left, box.bottom - frame.top]);
    pickNearest({ lat: spot.lat, lon: spot.lng });
  }
  function pickNearest(from: Point) {
    let best: number | undefined, near = Infinity;
    markers.forEach((marker, i) => {
      const d = metersBetween(from, marker);
      if (d < near) { near = d; best = i; }
    });
    setSelected(best);
  }

  return <>
    {focused && createPortal(<div className="bin-popup">
      {"count" in focused ? <>
        <strong>{focused.label}</strong>
        <div>{focused.count.toLocaleString("ko-KR")}곳 · {focused.kinds.map(kindLabel).join(" · ")}</div>
        {focused.precision === "station" && <p>{STATION_NOTICE}</p>}
        {focused.precision === "road" && <p>{ROAD_NOTICE}</p>}
      </> : <>
        <BinBadge kind={focused.kind} precision={focused.precision} />
        <div>{focused.title}</div>
        {focused.precision === "station" && <p>{STATION_NOTICE}</p>}
        {focused.precision === "road" && <p>{ROAD_NOTICE}</p>}
      </>}
    </div>, content)}
    {error && <span role="status">지도를 모두 표시하지 못했어요. 역 검색과 목록을 이용해 주세요.</span>}
    <div className={`bin-map-wrap${viewMode === "cozy3d" ? " is-cozy3d" : ""}${wide ? " is-worldmap" : ""}${focused && position ? " has-walk" : ""}`}>
      <div className="bin-map" aria-label="서울 수거함 지도" ref={host} hidden={error && !mapRef.current} />
      <div className="diorama-stage" ref={stageRef} onClickCapture={pickStation} />
      <div className="map-petal-layer" aria-hidden="true" style={{ pointerEvents: "none" }} ref={petals} />
      <Controls {...props} />
      <TownOverlay map={map} cozy={viewMode === "cozy3d"} level={props.activeLevel} home={position} coarse={props.coarse} settled={props.settled}
        target={focused} place={focused && {
          name: "count" in focused ? focused.label : focused.title,
          note: focused.precision === "station" ? STATION_NOTICE : focused.precision === "road" ? ROAD_NOTICE : undefined,
        }} growth={props.growth} onLocate={props.onLocate}
        onNearest={markers.length && !editing ? () => pickNearest(position ?? defaultCenter) : null}
        onClear={() => { setSelected(undefined); if (official) props.onClearOfficial(); }} />
    </div>
  </>;
}
