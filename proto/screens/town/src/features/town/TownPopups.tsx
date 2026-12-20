import type { AwSummary } from "@/domain/awData";
import { CATS } from "@/domain/kb";
import type { TownLevelMeta } from "@/domain/townLevel";
import { BIN_FRIENDS, BIN_OF, BinSprite, hasItemSprite, ItemSprite } from "@/shared/pixel/sprites";
import { BottomSheet } from "@/shared/ui/BottomSheet";

interface TownPopupsProps {
  open: "atlas" | "help" | null;
  onClose: () => void;
  aw: AwSummary;
  realLevel: TownLevelMeta;
}

export function TownPopups({ open, onClose, aw, realLevel }: TownPopupsProps) {
  return (
    <BottomSheet open={open !== null} onClose={onClose}
      title={open === "atlas" ? "배출 도감" : "우리 동네 도움말"}>
      {open === "atlas" ? (
        <>
          <div className="atlas-grid">
            {Object.values(CATS).map(({ id, short }) => {
              const count = aw.categoryCounts.get(id) ?? 0;
              const names = aw.itemNames.get(id);
              const sprite = aw.items.find(item => item.cat === id)?.spr;
              const bin = BIN_FRIENDS.find(friend => friend.k === (BIN_OF[id] ?? "general"));
              return (
                <div key={id} className={`atlas-slot${count ? "" : " empty"}`}>
                  <span style={{ width: 32 }}>
                    {sprite && hasItemSprite(sprite) ? <ItemSprite name={sprite} /> : bin && <BinSprite colors={bin.c} />}
                  </span>
                  <strong>{short} · {count}개</strong>
                  <small>{names?.join(", ") ?? "기록 없음"}</small>
                </div>
              );
            })}
          </div>
          <a className="btn pri" href="../../guide/catalog.html">품목별 가이드 · 입체 도감</a>
        </>
      ) : (
        <ol className="help-list">
          <li>기본 지도는 서울 공공데이터와 CSV에 등록된 수거함을 보여 줘요. 실시간 정보는 아니에요.</li>
          <li>지도에서 <b>3D 우리 동네</b>를 누르면 같은 동네를 입체로 볼 수 있어요.</li>
          <li>배출 기록이 쌓이면 Lv.1부터 Lv.5까지 성장해요. 단계 칩으로 미리 봐도 실제 단계(Lv.{realLevel.level})는 바뀌지 않아요.</li>
          <li>홈 배출 기록(aw.records)과 설정 지역(aw.region)은 읽기만 하고 변경하지 않아요.</li>
        </ol>
      )}
    </BottomSheet>
  );
}
