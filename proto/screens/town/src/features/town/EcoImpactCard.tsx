import type { AwSummary } from "@/domain/awData";
import { computeEcoImpact } from "@/domain/villageGrowth";

function formatTenths(n: number): string {
  const tenths = Math.round(n * 10);
  const whole = Math.trunc(tenths / 10);
  const frac = Math.abs(tenths % 10);
  return frac === 0 ? String(whole) : `${whole}.${frac}`;
}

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
      <p className="eco-note">
        아낀 매립 무게 {impact.landfillSavedG} g은 페트 품목 평균 {impact.petItemWeightG} g으로 약 {formatTenths(impact.petItemMassEq)}개예요. 병 부피가 아니라 무게만 견줬어요.
      </p>
      <a className="btn" href="../../home/">홈에서 분리배출 기록하기</a>
      <p className="eco-note">
        1회 배출 평균 추정치예요. CO₂는 kg, 매립 무게는 g, 전력은 Wh이고 배출을 마친 품목만 더해요. 3D 동네는 Lv.1(수거통·트럭 다수)에서 Lv.5(숲·동물 다수)로 반전 시각화돼요.
      </p>
      <p className="eco-note">{impact.sourceNote}</p>
    </section>
  );
}
