import type { AwSummary } from "@/domain/awData";
import { CATS } from "@/domain/kb";
import { TOWN_LEVEL_THRESHOLDS, type TownLevel } from "@/domain/townLevel";
import { BIN_FRIENDS, BIN_OF, BinSprite, hasItemSprite, ItemSprite } from "@/shared/pixel/sprites";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { RecordList } from "./RecordList";

export type TownPopup = "atlas" | "help" | "records";

const TITLES: Record<TownPopup, string> = { atlas: "배출 도감", help: "우리 동네 도움말", records: "전체 배출내역" };

interface TownPopupsProps {
  open: TownPopup | null;
  onClose: () => void;
  aw: AwSummary;
  realLevel: TownLevel;
  onPreviewLevel: (lv: TownLevel | null) => void;
}

export function TownPopups({ open, onClose, aw, realLevel, onPreviewLevel }: TownPopupsProps) {
  function preview(level: TownLevel | null) {
    onPreviewLevel(level);
    onClose();
  }

  return (
    <BottomSheet open={open !== null} onClose={onClose} title={TITLES[open ?? "help"]}>
      {open === "records" ? <RecordList records={aw.records} /> : open === "atlas" ? (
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
        <>
          <ol className="help-list">
            <li>지도에서 <b>3D 우리 동네</b>를 누르면 같은 동네를 입체로 볼 수 있어요.</li>
            <li>배출 기록이 쌓이면 Lv.1부터 Lv.5까지 성장해요. 미리 봐도 내 레벨(Lv.{realLevel})은 바뀌지 않아요.</li>
          </ol>
          <fieldset className="help-preview">
            <legend>동네 변화 미리보기</legend>
            {TOWN_LEVEL_THRESHOLDS.map(({ level }) => (
              <button key={level} type="button" className="chip" onClick={() => preview(level)}>Lv.{level}</button>
            ))}
            <button type="button" className="chip on" onClick={() => preview(null)}>내 레벨로</button>
          </fieldset>
          <p className="help-attribution">지도 출처: OpenFreeMap · OpenStreetMap · MapLibre</p>
        </>
      )}
    </BottomSheet>
  );
}
