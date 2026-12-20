import type { AwSummary } from "@/domain/awData";
import { computeEcoImpact } from "@/domain/villageGrowth";

export function EcoImpactCard({ aw }: { aw: AwSummary }) {
  const impact = computeEcoImpact(aw.items.map(item => item.cat), aw.disposals);
  return (
    <section className="card eco-card" aria-labelledby="eco-title">
      <h2 className="card-h" id="eco-title">환경보호 효과</h2>
      <div className="eco-grid">
        <div className="eco-tile"><span>CO₂ 감축량</span><strong>{impact.co2SavedKg} kg</strong></div>
        <div className="eco-tile"><span>매립지 절감</span><strong>{impact.landfillSavedG} g</strong></div>
        <div className="eco-tile"><span>절약 전력</span><strong>{impact.energySavedWh} Wh</strong></div>
        <div className="eco-tile"><span>생태 회복 지수</span><strong>{impact.ecoRecoveryPct}%</strong></div>
      </div>
      <a className="btn pri" href="../../home/">홈에서 분리배출 기록하기</a>
      <small>{impact.sourceNote}</small>
    </section>
  );
}
