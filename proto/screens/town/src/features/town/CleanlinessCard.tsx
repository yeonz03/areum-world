import type { AwRegion, AwSummary } from "@/domain/awData";
import type { CommunityStatsSnapshot } from "@/domain/communityStats";
import type { TownLevelMeta } from "@/domain/townLevel";

interface CleanlinessCardProps {
  aw: AwSummary;
  region: AwRegion;
  realLevel: TownLevelMeta;
  activeLevel: TownLevelMeta;
  isPreviewing: boolean;
  community: CommunityStatsSnapshot;
  onOpenRecords: () => void;
}

function meterPct(level: number, progressPct: number): number {
  if (level >= 5) return 100;
  return Math.min(100, level * 20 + progressPct / 5);
}

export function CleanlinessCard({ aw, region, realLevel, activeLevel, isPreviewing, community, onOpenRecords }: CleanlinessCardProps) {
  const milestone = realLevel.nextMinDisposals === null
    ? "최고 단계 달성"
    : `${realLevel.nextMinDisposals}회에 Lv.${realLevel.level + 1}`;
  const width = meterPct(activeLevel.level, activeLevel.progressPct);
  const percent = Math.round(width);

  return (
    <section className="card clean-card" aria-labelledby="clean-title">
      <div className="clean-bar">
        <h2 className="card-h clean-bar-label" id="clean-title">
          얼마나 깨끗해졌는지 · Lv.{activeLevel.level}{isPreviewing && " (미리보기)"}
        </h2>
        <span className="clean-bar-pct">{percent}%</span>
        <div className="clean-meter" role="progressbar" aria-labelledby="clean-title"
          aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div className="clean-meter-fill" style={{ width: `${width}%` }} />
        </div>
      </div>
      <div className="clean-head">
        <span className="region-pill">{region.sigungu}{region.isDemo && " (예시)"}</span>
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
              <div key={cat} style={{ display: "grid", gridTemplateColumns: "6em 1fr 4em", alignItems: "center", gap: 9 }}>
                <span>{label}</span>
                <div className="stats-bar-track">
                  <div className="stats-bar-fill" style={{ width: `${pct}%`, backgroundColor: color }} />
                </div>
                <span>{n}개</span>
              </div>
            ))}
          </div>
        )}
        {aw.disposals > 0 && <button type="button" className="btn" onClick={onOpenRecords}>전체 배출내역 보기</button>}
      </section>
    </section>
  );
}
