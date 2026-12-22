import { useEffect, useState } from "react";
import { useAwRecords, useAwRegion } from "@/core/useAwStorage";
import { buildLocalCommunityStats, fetchCommunityStats, type CommunityStatsSnapshot } from "@/domain/communityStats";
import { computeTownLevel, getDistrictCenter, getTownLevelMeta, type TownLevel } from "@/domain/townLevel";
import type { MapViewMode } from "@/features/local/BinMap";
import { NearbyDropoffMap } from "@/features/local/NearbyDropoffMap";
import { CleanlinessCard } from "./CleanlinessCard";
import { EcoImpactCard } from "./EcoImpactCard";
import { TownPopups } from "./TownPopups";
import { useGrowth } from "./useGrowth";
import "./town.css";

export function TownScreen() {
  const aw = useAwRecords();
  const region = useAwRegion();
  const defaultCenter = getDistrictCenter(region.districtId);
  const [viewMode, setViewMode] = useState<MapViewMode>("cozy3d");
  const [previewLevel, setPreviewLevel] = useState<TownLevel | null>(null);
  const [popup, setPopup] = useState<"atlas" | "help" | null>(null);
  const [community, setCommunity] = useState<CommunityStatsSnapshot>(() => buildLocalCommunityStats(aw));

  useEffect(() => {
    const controller = new AbortController();
    setCommunity(buildLocalCommunityStats(aw));
    void fetchCommunityStats(aw, { region: region.districtId, signal: controller.signal }).then(snapshot => {
      if (!controller.signal.aborted) setCommunity(snapshot);
    });
    return () => controller.abort();
  }, [aw, region.districtId]);

  const effectiveDisposals = Math.max(aw.disposals, community.source === "api" ? community.records : 0);
  const realLevel = computeTownLevel(effectiveDisposals);
  const growth = useGrowth(aw.disposals);
  const levelAt = (mine: number) => computeTownLevel(effectiveDisposals - (aw.disposals - mine));
  const shownLevel = levelAt(growth.shown);
  const activeLevel = previewLevel === null ? shownLevel : getTownLevelMeta(previewLevel);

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
        growth={{
          shown: growth.shown, gained: growth.gained, start: growth.start,
          leveled: shownLevel.level > levelAt(growth.from).level ? `Lv.${shownLevel.level} ${shownLevel.title}가 됐어요!` : null,
          next: shownLevel.nextMinDisposals === null ? "최고 단계까지 자랐어요."
            : `Lv.${shownLevel.level + 1}까지 ${shownLevel.nextMinDisposals - effectiveDisposals + aw.disposals - growth.shown}번 남았어요.`,
        }}
        belowMap={<CleanlinessCard aw={aw} region={region} realLevel={realLevel} activeLevel={activeLevel}
          isPreviewing={previewLevel !== null} community={community} />}
      />
      <EcoImpactCard aw={aw} />
      <TownPopups open={popup} onClose={() => setPopup(null)} aw={aw} realLevel={realLevel.level} onPreviewLevel={setPreviewLevel} />
    </div>
  );
}
