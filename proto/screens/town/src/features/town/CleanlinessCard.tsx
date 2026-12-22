import type { AwRegion, AwSummary } from "@/domain/awData";
import {
  extraTiedText,
  rankCategoryBars,
  statsNoticeText,
  topItemInsight,
  visibleDistrictRanking,
  type CommunityStatsSnapshot,
  type StatsNotice,
  type StatsScope,
} from "@/domain/communityStats";
import type { TownLevelMeta } from "@/domain/townLevel";

export type { StatsScope };

interface CleanlinessCardProps {
  aw: AwSummary;
  region: AwRegion;
  realLevel: TownLevelMeta;
  activeLevel: TownLevelMeta;
  isPreviewing: boolean;
  community: CommunityStatsSnapshot;
  statsScope: StatsScope;
  notice: StatsNotice;
  onChangeScope: (scope: StatsScope) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

function meterPct(level: number, progressPct: number): number {
  if (level >= 5) return 100;
  return Math.min(100, level * 20 + progressPct / 5);
}

export function CleanlinessCard({
  aw,
  region,
  realLevel,
  activeLevel,
  isPreviewing,
  community,
  statsScope,
  notice,
  onChangeScope,
  onRefresh,
  isRefreshing,
}: CleanlinessCardProps) {
  const milestone = realLevel.nextMinDisposals === null
    ? "최고 단계 달성"
    : `${realLevel.nextMinDisposals}회에 Lv.${realLevel.level + 1}`;
  const width = meterPct(activeLevel.level, activeLevel.progressPct);
  const percent = Math.round(width);
  const bars = rankCategoryBars(community.byCat);
  const insight = topItemInsight(community.topItems);
  const districts = visibleDistrictRanking(community, statsScope);
  const noticeText = statsNoticeText(notice, community.source);
  const tieText = extraTiedText(insight.lines[insight.lines.length - 1]?.n ?? 0, insight.extraTied);
  const showBreakdown = community.records > 0 || community.items > 0;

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
      <section className="community-box" aria-labelledby="stats-title" aria-busy={isRefreshing}>
        <div className="clean-head">
          <h3 className="card-h" id="stats-title">모두의 배출 현황</h3>
          <span className="region-pill">{community.sourceLabel}</span>
        </div>
        <div className="stats-controls">
          <div className="scope-group" role="group" aria-label="배출 현황 범위">
            <button
              type="button"
              className={`scope-chip${statsScope === "district" ? " on" : ""}`}
              aria-pressed={statsScope === "district"}
              onClick={() => onChangeScope("district")}
            >
              내 동네
            </button>
            <button
              type="button"
              className={`scope-chip${statsScope === "seoul" ? " on" : ""}`}
              aria-pressed={statsScope === "seoul"}
              onClick={() => onChangeScope("seoul")}
            >
              서울 전체
            </button>
          </div>
          <button
            type="button"
            className="refresh-btn"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label={isRefreshing ? "갱신 중 — 모두의 배출 현황" : "새로고침 — 모두의 배출 현황"}
          >
            {isRefreshing ? "갱신 중…" : "새로고침"}
          </button>
        </div>
        <div role="status" aria-live="polite">
          {noticeText && (
            <p className="stats-note">
              {noticeText}
              {notice === "zero" && community.source === "local" && (
                <> <a href="../../home/">홈에서 첫 배출을 기록해 보세요.</a></>
              )}
            </p>
          )}
        </div>
        <div className="stats-tiles">
          <div className="stats-tile"><span>배출 기록</span><strong>{community.records}건</strong></div>
          <div className="stats-tile"><span>분류 품목</span><strong>{community.items}개</strong></div>
        </div>
        {showBreakdown && bars.length > 0 && (
          <div className="stats-block">
            <h4 className="stats-sub">분류</h4>
            <ul className="stats-bars">
              {bars.map(bar => (
                <li className="stats-bar" key={bar.cat}>
                  <span className="stats-bar-label" title={bar.label}>{bar.label}</span>
                  <div className="stats-bar-track">
                    <div className="stats-bar-fill" style={{ width: `${bar.barPct}%`, backgroundColor: bar.color }} />
                  </div>
                  <span className="stats-bar-n">{bar.n}개</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {showBreakdown && insight.lines.length > 0 && (
          <div className="stats-block">
            <h4 className="stats-sub">많이 나온 품목</h4>
            <ol className="stats-inline">
              {insight.lines.map(line => (
                <li key={`${line.cat}:${line.name}`}>
                  <span>{line.rank}위 {line.name}</span>
                  <b>{line.n}{line.unit}</b>
                </li>
              ))}
            </ol>
            {tieText && <p className="stats-note">{tieText}</p>}
          </div>
        )}
        {showBreakdown && districts.length > 0 && (
          <div className="stats-block">
            <h4 className="stats-sub">구별 상위</h4>
            <ol className="stats-inline">
              {districts.map(district => (
                <li key={district.id}>
                  <span>{district.name}</span>
                  <b>{district.n}개</b>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
    </section>
  );
}
