import { useEffect, useRef, useState } from "react";
import { useAwRecords, useAwRegion } from "@/core/useAwStorage";
import {
  applyCommunityStatsResult,
  canQueryRemoteRecordsApi,
  communityStatsFallback,
  fetchCommunityStats,
  initialCommunityStatsView,
  reconcileCommunityStatsView,
  townProgressDisposals,
} from "@/domain/communityStats";
import { computeTownLevel, getDistrictCenter, getTownLevelMeta, type TownLevel } from "@/domain/townLevel";
import type { MapViewMode } from "@/features/local/BinMap";
import { NearbyDropoffMap } from "@/features/local/NearbyDropoffMap";
import { CleanlinessCard, type StatsScope } from "./CleanlinessCard";
import { EcoImpactCard } from "./EcoImpactCard";
import { TownPopups } from "./TownPopups";
import "./town.css";

export function TownScreen() {
  const aw = useAwRecords();
  const region = useAwRegion();
  const defaultCenter = getDistrictCenter(region.districtId);
  const [viewMode, setViewMode] = useState<MapViewMode>("basic");
  const [previewLevel, setPreviewLevel] = useState<TownLevel | null>(null);
  const [popup, setPopup] = useState<"atlas" | "help" | null>(null);
  const [statsScope, setStatsScope] = useState<StatsScope>("district");
  const [refreshSeq, setRefreshSeq] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [view, setView] = useState(() => initialCommunityStatsView(aw, region.districtId, canQueryRemoteRecordsApi()));
  const viewRef = useRef(view);
  const requestRef = useRef(0);
  const model = reconcileCommunityStatsView(view, aw, region.districtId, canQueryRemoteRecordsApi());
  if (model !== view) setView(model);
  viewRef.current = model;

  useEffect(() => {
    const requestId = ++requestRef.current;
    const controller = new AbortController();
    const remoteEnabled = canQueryRemoteRecordsApi();
    const fallback = communityStatsFallback(viewRef.current, statsScope, aw, region.districtId);
    if (!remoteEnabled || (statsScope === "district" && region.districtId === null)) {
      setIsRefreshing(false);
      setView(current => remoteEnabled
        ? reconcileCommunityStatsView(current, aw, region.districtId, true)
        : applyCommunityStatsResult(current, {
          scope: statsScope,
          districtId: region.districtId,
          aw,
          fallback,
          result: fallback,
          remoteEnabled: false,
          requestId,
          currentRequestId: requestId,
          aborted: false,
        }));
      return () => controller.abort();
    }
    setIsRefreshing(true);
    void fetchCommunityStats(aw, {
      region: statsScope === "district" ? region.districtId : null,
      signal: controller.signal,
      fallback,
      enableRemote: true,
    }).then(result => {
      if (requestId !== requestRef.current || controller.signal.aborted) return;
      setView(current => applyCommunityStatsResult(current, {
        scope: statsScope,
        districtId: region.districtId,
        aw,
        fallback,
        result,
        remoteEnabled: true,
        requestId,
        currentRequestId: requestRef.current,
        aborted: false,
      }));
      setIsRefreshing(false);
    });
    return () => {
      controller.abort();
      setIsRefreshing(false);
    };
  }, [aw, region.districtId, statsScope, refreshSeq]);

  const community = statsScope === "district" ? model.district : model.seoul;
  const realLevel = computeTownLevel(townProgressDisposals(aw.disposals, model.districtRecords));
  const activeLevel = previewLevel === null ? realLevel : getTownLevelMeta(previewLevel);

  return (
    <div className="town-screen">
      <NearbyDropoffMap
        defaultCenter={defaultCenter}
        regionLabel={region.sigungu}
        viewMode={viewMode}
        activeLevel={activeLevel.level}
        realLevel={realLevel.level}
        previewLevel={previewLevel}
        onToggleViewMode={() => {
          setPreviewLevel(null);
          setViewMode(mode => mode === "basic" ? "cozy3d" : "basic");
        }}
        onSelectPreviewLevel={setPreviewLevel}
        onOpenAtlas={() => setPopup("atlas")}
        onOpenHelp={() => setPopup("help")}
        belowMap={<CleanlinessCard aw={aw} region={region} realLevel={realLevel} activeLevel={activeLevel}
          isPreviewing={previewLevel !== null} community={community} statsScope={statsScope}
          notice={model.notices[statsScope]}
          onChangeScope={setStatsScope} onRefresh={() => setRefreshSeq(n => n + 1)} isRefreshing={isRefreshing} />}
      />
      <EcoImpactCard aw={aw} />
      <TownPopups open={popup} onClose={() => setPopup(null)} aw={aw} realLevel={realLevel.level} onPreviewLevel={setPreviewLevel} />
    </div>
  );
}
