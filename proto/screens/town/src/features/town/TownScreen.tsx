import { useEffect, useState } from "react";
import { useAwRecords, useAwRegion } from "@/core/useAwStorage";
import { buildLocalCommunityStats, fetchCommunityStats, type CommunityStatsSnapshot } from "@/domain/communityStats";
import { computeTownLevel, getDistrictCenter, getTownLevelMeta, type TownLevel } from "@/domain/townLevel";
import type { MapViewMode } from "@/features/local/BinMap";
import { NearbyDropoffMap } from "@/features/local/NearbyDropoffMap";
import { CleanlinessCard } from "./CleanlinessCard";
import { EcoImpactCard } from "./EcoImpactCard";
import { wantsRecords } from "@/domain/recordList";
import { TownPopups, type TownPopup } from "./TownPopups";
import "./town.css";

export function TownScreen() {
  const aw = useAwRecords();
  const region = useAwRegion();
  const defaultCenter = getDistrictCenter(region.districtId);
  const [viewMode, setViewMode] = useState<MapViewMode>("basic");
  const [previewLevel, setPreviewLevel] = useState<TownLevel | null>(null);
  const [popup, setPopup] = useState<TownPopup | null>(() => wantsRecords(window.location.search) ? "records" : null);
  const [community, setCommunity] = useState<CommunityStatsSnapshot>(() => buildLocalCommunityStats(aw));

  useEffect(() => {
    const controller = new AbortController();
    setCommunity(buildLocalCommunityStats(aw));
    void fetchCommunityStats(aw, { region: region.districtId, signal: controller.signal }).then(snapshot => {
      if (!controller.signal.aborted) setCommunity(snapshot);
    });
    return () => controller.abort();
  }, [aw, region.districtId]);

  function closePopup() {
    setPopup(null);
    // 새로 고쳤을 때 닫은 목록이 다시 열리지 않게 주소를 정리한다
    if (wantsRecords(window.location.search)) window.history.replaceState(window.history.state, "", window.location.pathname);
  }

  const effectiveDisposals = Math.max(aw.disposals, community.source === "api" ? community.records : 0);
  const realLevel = computeTownLevel(effectiveDisposals);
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
          isPreviewing={previewLevel !== null} community={community} onOpenRecords={() => setPopup("records")} />}
      />
      <EcoImpactCard aw={aw} />
      <TownPopups open={popup} onClose={closePopup} aw={aw} realLevel={realLevel.level} onPreviewLevel={setPreviewLevel} />
    </div>
  );
}
