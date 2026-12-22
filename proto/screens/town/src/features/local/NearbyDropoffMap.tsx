import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  binDistance, DEFAULT_KIND, DROPOFF_KIND_META, formatBinRadiusSummary, loadBins, loadDirectory, movePin, nearestBins, PIN_DEBOUNCE_MS, restorePin, SEARCH_RADIUS_M, summarizeBinRadius,
  type OfficialDirectory as Directory,
  type BinPosition, type BinResults, type DropoffKind, type OfficialMarker, type Point,
} from "@/domain/bins";
import { cityDropoffs } from "@/domain/binMarkers";
import { formatLocateAccuracy, formatNearbyDistance, isCoarseFix, locateUser, type LocateFix } from "@/domain/locateUser";
import type { TownLevel } from "@/domain/townLevel";
import type { MapViewMode } from "./BinMap";
import { matchLocalStations } from "@/domain/stationSearch";
import "./bins.css";
import { BinBadge, ROAD_NOTICE, STATION_NOTICE } from "./BinBadge";
import { OfficialDirectory } from "./OfficialDirectory";
import { LocationButton } from "./LocationButton";

const BinMap = lazy(() => import("./BinMap").catch(() => ({
  default: () => <p role="status">지도를 불러오지 못했어요. 역 검색과 목록을 이용해 주세요.</p>,
})));
const radiusLabel = formatNearbyDistance(SEARCH_RADIUS_M, false);

export interface NearbyDropoffMapProps {
  defaultCenter: Point;
  regionLabel: string;
  viewMode: MapViewMode;
  activeLevel: TownLevel;
  realLevel: TownLevel;
  previewLevel: TownLevel | null;
  onToggleViewMode: () => void;
  onSelectPreviewLevel: (level: TownLevel | null) => void;
  onOpenAtlas: () => void;
  onOpenHelp: () => void;
  belowMap?: ReactNode;
}

export function NearbyDropoffMap({ belowMap, ...props }: NearbyDropoffMapProps) {
  const [pin, setPin] = useState(restorePin);
  const [preview, setPreview] = useState<LocateFix>();
  const position = preview ?? pin.current;
  const [editing, setEditing] = useState(false);
  const [official, setOfficial] = useState<OfficialMarker | null>(null);
  const [query, setQuery] = useState("");
  const stations = matchLocalStations(query).filter(station => station.subLabel.startsWith("서울"));
  const [online, setOnline] = useState(navigator.onLine);
  const [notice, setNotice] = useState("");
  const [locating, setLocating] = useState(false);
  const measuring = useRef<AbortController | null>(null);
  const [retry, setRetry] = useState(0);
  const [loaded, setLoaded] = useState<{ position: BinPosition; result: BinResults }>();
  const [catalog, setCatalog] = useState<BinResults>();
  const [kinds, setKinds] = useState(new Set<DropoffKind>([DEFAULT_KIND]));
  const [directory, setDirectory] = useState<Directory | null>();
  const result = loaded?.position === position ? loaded?.result : undefined;
  const outside = result?.status === "outside";
  const accuracy = position && position.source !== "manual" ? position.accuracyMeters : undefined;
  const coarse = isCoarseFix(accuracy, position?.source);
  function requestDirectory() {
    setDirectory(undefined);
    void loadDirectory().then(setDirectory, () => setDirectory(null));
  }
  const needsStations = (result?.status === "ready" || catalog?.status === "ready") && kinds.has("recycle");
  useEffect(() => {
    if (directory === undefined) requestDirectory();
  }, [directory]);
  const bins = useMemo(() => position && result?.status === "ready"
    ? nearestBins(result.rows, position, kinds, { official: directory ?? undefined }) : [], [result, position, kinds, directory]);
  const closest = bins[0];
  const radiusCopy = useMemo(() => {
    if (!position || result?.status !== "ready" || kinds.size === 0) return null;
    const summary = summarizeBinRadius(result.rows, position, kinds, directory ?? undefined);
    return formatBinRadiusSummary(summary, coarse, formatLocateAccuracy(position.source, accuracy));
  }, [result, position, kinds, directory, coarse, accuracy]);
  const dates = [...new Set(bins.filter(bin => bin.precision === "exact").map(bin => bin.baseDate).filter(Boolean))].sort();
  const shardRows = catalog?.status === "ready" ? catalog.rows : result?.status === "ready" ? result.rows : undefined;
  const markers = useMemo(
    () => cityDropoffs(shardRows, directory?.rows, kinds),
    [shardRows, directory, kinds],
  );

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      measuring.current?.abort();
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    void loadBins(props.defaultCenter, ctrl.signal, setCatalog);
    return () => ctrl.abort();
  }, [props.defaultCenter, retry]);

  useEffect(() => {
    if (!position) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      void loadBins(position, ctrl.signal, result => setLoaded({ position, result }));
    }, position.source === "manual" ? PIN_DEBOUNCE_MS : 0);
    return () => { ctrl.abort(); clearTimeout(timer); };
  }, [position, retry]);

  function stopMeasurement() {
    measuring.current?.abort();
    setPreview(undefined);
    setLocating(false);
    setNotice("");
  }

  function apply(next: BinPosition | "undo") {
    stopMeasurement();
    setEditing(false);
    setPin(movePin(pin, next));
    setOfficial(null);
    setNotice(next === "undo" ? "이전 위치로 되돌렸어요." : next.source === "manual"
      ? "직접 고른 위치로 바꿨어요." : next.hint ?? "");
  }

  async function measure() {
    measuring.current?.abort();
    const ctrl = new AbortController();
    measuring.current = ctrl;
    setLocating(true);
    setEditing(false);
    setOfficial(null);
    setNotice("기기에서 위치를 확인하고 있어요.");
    const fix = await locateUser({
      signal: ctrl.signal,
      skipIp: !!position,
      ipNoticeSeen: false,
      onNotice: setNotice,
      onRefining: candidate => {
        if (position?.source === "manual" && isCoarseFix(candidate.accuracyMeters, candidate.source)) {
          setNotice(`${formatLocateAccuracy(candidate.source, candidate.accuracyMeters)}. 위치 정확도를 높이는 중이에요.`);
          return;
        }
        setPreview(candidate);
        setNotice("위치 정확도를 높이는 중이에요.");
      },
    });
    if (ctrl.signal.aborted) return;
    setPreview(undefined);
    setLocating(false);
    if (!fix.ok) setNotice(fix.message);
    else if (position?.source === "manual" && isCoarseFix(fix.accuracyMeters, fix.source)) {
      setNotice(`${formatLocateAccuracy(fix.source, fix.accuracyMeters)}. 직접 고른 위치를 유지해요.`);
    } else apply(fix);
  }

  const summary = !position ? null
    : !result ? "서울 공공데이터를 확인하고 있어요."
    : outside ? "지금은 서울에서만 쓸 수 있어요. 서울 지도에서 위치를 골라 주세요."
    : result.status === "failed" ? "서울 지역 데이터를 못 불러왔어요."
    : !kinds.size ? "찾을 수거함을 하나 이상 골라 주세요."
    : closest ? <>가까운 등록 지점 · {binDistance(closest, coarse)} {closest.name || closest.address} <BinBadge {...closest} /></>
    : needsStations && directory === undefined ? "역 근처 자료를 확인하고 있어요."
    : needsStations && directory === null ? "불러온 자료에는 가까운 등록 지점이 없어요."
    : `반경 ${radiusLabel} 안에 선택한 종류로 등록된 지점이 없어요.`;

  return (
    <section className="seoul-bins" aria-label={`${props.regionLabel} 중심 분리수거함 지도`}>
      <Suspense fallback={<p role="status">지도를 열고 있어요.</p>}>
        <BinMap {...props} position={outside && (editing || position?.source !== "gps") ? null : position}
          markers={markers} editing={editing} official={official}
          onPick={({ lat, lon }) => apply({ source: "manual", lat, lon })} />
      </Suspense>
      {belowMap}
      <div className="card seoul-bins-tools">
      {editing && <strong role="status">지도에서 원하는 곳을 눌러 주세요.</strong>}
      {official && <button type="button" className="btn" onClick={() => setOfficial(null)}>전체 목록의 위치 보기 닫기</button>}
      {summary && <strong role="status">{summary}</strong>}
      {radiusCopy && (
        <div className="bin-radius" aria-label="반경 500m 등록 지점 분포">
          <p>{radiusCopy.center}</p>
          <p className="bin-radius-total">{radiusCopy.total}</p>
          {radiusCopy.kinds.length > 0 && (
            <ul className="bin-radius-kinds">
              {radiusCopy.kinds.map(item => <li key={item.kind}>{item.text}</li>)}
            </ul>
          )}
          {radiusCopy.note && <p>{radiusCopy.note}</p>}
          {radiusCopy.empty && <p>{radiusCopy.empty}</p>}
        </div>
      )}
      {!online && <span role="status">오프라인이에요. 전에 받은 데이터만 볼 수 있어요.</span>}
      {needsStations && directory === null && <div role="status">역 근처 자료를 못 불러왔어요. <button type="button" className="btn" onClick={requestDirectory}>다시 받기</button></div>}
      {(result?.status === "failed" || catalog?.status === "failed") && <button className="btn" type="button" onClick={() => {
        setLoaded(undefined);
        setRetry(n => n + 1);
      }}>데이터 다시 받기</button>}
      {position && <div>{formatLocateAccuracy(position.source, accuracy)}</div>}
      {notice && <div role="status">{notice}</div>}
      <div className="row">
        <LocationButton locating={locating} retry={!!position || !!notice} measure={measure}
          manual={() => { setOfficial(null); setEditing(true); }} />
        <button type="button" className={`btn${coarse || outside ? " pri" : ""}`} aria-pressed={editing}
          onClick={() => { if (locating) stopMeasurement(); setOfficial(null); setEditing(!editing); }}>{editing ? "위치 선택 취소" : "지도에 직접 찍기"}</button>
        {pin.previous !== undefined && <button type="button" className="btn" onClick={() => apply("undo")}>위치 되돌리기</button>}
      </div>
      {!position && <small>기기 측정에 실패하면 외부 서비스로 IP 기반 위치를 추정해요.</small>}
      <details>
        <summary>서울 주요 역 검색</summary>
        <input type="search" className="input-box" aria-label="역 이름" placeholder="역 이름을 입력해 주세요"
          value={query} onChange={event => setQuery(event.target.value)} />
        <div className="chips">
          {stations.map(station => (
            <button type="button" className="chip" key={station.id}
              onClick={() => apply({ lat: station.lat, lon: station.lon, source: "manual" })}>{station.name}</button>
          ))}
        </div>
        {!stations.length &&
          <small>등록된 역이 없어요. 지도에서 직접 골라 주세요.</small>}
      </details>
      <div className="chips" role="group" aria-label="찾을 종류">
        {Object.values(DROPOFF_KIND_META).map(({ label, icon }) => {
          const on = kinds.has(icon);
          return <button key={icon} type="button" aria-pressed={on} className={`chip${on ? " on" : ""}`}
            onClick={() => {
              const next = new Set(kinds);
              if (on) next.delete(icon);
              else next.add(icon);
              setKinds(next);
            }}>{on ? "✓ " : "+ "}{label}</button>;
        })}
      </div>
      {dates.length > 0 && <small>공공데이터포털 표준데이터 · 기준일 {dates.length === 1 ? dates[0] : `${dates[0]} ~ ${dates.at(-1)}`}</small>}
      <details>
        <summary>가까운 수거함 {position && result?.status === "ready" && `· ${bins.length}곳`}</summary>
        {!position && <small>내 위치를 확인하거나 지도에서 위치를 골라 주세요.</small>}
        {bins.map((bin, i) => (
          <details key={`${bin.kind}:${bin.lat}:${bin.lon}:${i}`}>
            <summary><b>{binDistance(bin, coarse)}</b> <BinBadge {...bin} /> · {bin.name || bin.address}</summary>
            {bin.precision === "station" && <div>{STATION_NOTICE}</div>}
            {bin.precision === "road" && <div>{ROAD_NOTICE}</div>}
            <div>주소: {bin.address || "미등록"}</div>
            <div>세부 위치: {bin.detail || "미등록"}</div>
            <div>관리기관: {bin.agency || "미등록"}</div>
            <div>전화: {bin.phone ? <a href={`tel:${bin.phone.replace(/[^0-9+]/g, "")}`}>{bin.phone}</a> : "미등록"}</div>
            <div>{bin.precision === "station" ? `${directory?.source} · ${bin.baseDate}` : `기준일: ${bin.baseDate || "미등록"}`}</div>
          </details>
        ))}
      </details>
      <OfficialDirectory data={directory} load={requestDirectory} address={closest?.address} onShow={marker => { if (locating) stopMeasurement(); setEditing(false); setOfficial(marker); }} />
      </div>
    </section>
  );
}
