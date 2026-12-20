import type { AwRegion, AwSummary } from "@/domain/awData";
import type { CommunityStatsSnapshot } from "@/domain/communityStats";
import { TOWN_LEVEL_THRESHOLDS, type TownLevelMeta } from "@/domain/townLevel";

interface CleanlinessCardProps {
  aw: AwSummary;
  region: AwRegion;
  realLevel: TownLevelMeta;
  activeLevel: TownLevelMeta;
  isPreviewing: boolean;
  community: CommunityStatsSnapshot;
}

export function CleanlinessCard({ aw, region, realLevel, activeLevel, isPreviewing, community }: CleanlinessCardProps) {
  const milestone = realLevel.nextMinDisposals === null
    ? "최고 단계 달성"
    : `${realLevel.nextMinDisposals}회에 Lv.${realLevel.level + 1}`;

  return (
    <section className="card clean-card" aria-labelledby="clean-title">
      <div className="clean-head">
        <h2 className="card-h" id="clean-title">얼마나 깨끗해졌는지</h2>
        <span className="lv-badge">Lv.{activeLevel.level}{isPreviewing && " (미리보기)"}</span>
        <span className="region-pill">{region.sigungu}{region.isDemo && " (예시)"}</span>
      </div>
      <div>
        <div className="clean-meter" role="progressbar" aria-labelledby="clean-title"
          aria-valuenow={activeLevel.cleanlinessPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="clean-meter-fill" style={{ width: `${activeLevel.cleanlinessPct}%` }} />
        </div>
        <div className="clean-ticks">
          {TOWN_LEVEL_THRESHOLDS.map(({ level }) => <span key={level}>Lv.{level}</span>)}
        </div>
      </div>
      <small>배출 완료 {aw.disposals}회 · {milestone} · {activeLevel.description}</small>
      <section className="community-box" aria-labelledby="stats-title">
        <div className="clean-head">
          <h3 className="card-h" id="stats-title">모두의 배출 현황</h3>
          <span className="region-pill">{community.sourceLabel}</span>
        </div>
        <div className="stats-tiles">
          <div className="stats-tile"><span>배출 기록</span><strong>{community.records}건</strong></div>
          <div className="stats-tile"><span>분류 품목</span><strong>{community.items}개</strong></div>
        </div>
        {community.records === 0 ? (
          <a href="../../home/">홈에서 첫 배출을 기록해 보세요.</a>
        ) : (
          <div className="stats-bars">
            {community.byCat.slice(0, 5).map(({ cat, label, n, pct, color }) => (
              <div key={cat} style={{ display: "grid", gridTemplateColumns: "6em 1fr 4em", alignItems: "center", gap: 8 }}>
                <span>{label}</span>
                <div className="stats-bar-track">
                  <div className="stats-bar-fill" style={{ width: `${pct}%`, backgroundColor: color }} />
                </div>
                <span>{n}개</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
