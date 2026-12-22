import { useEffect, useRef, useState } from "react";
import type { AwItem, AwRecord } from "@/domain/awData";
import { CATS } from "@/domain/kb";
import { recordDate, recordsSum, recordTitle } from "@/domain/recordList";
import { BIN_FRIENDS, BIN_OF, BinSprite, hasItemSprite, ItemSprite } from "@/shared/pixel/sprites";

type ThumbOf = (item: AwItem) => string;

/** 버린 쓰레기 그림은 홈의 item-art.js 하나로 관리한다. 못 읽으면 우리 동네 그림을 쓴다. */
function useHomeArt(): ThumbOf | null | undefined {
  const [thumbOf, setThumbOf] = useState<ThumbOf | null>();
  useEffect(() => {
    let alive = true;
    const url = new URL("../../home/item-art.js", document.baseURI).href;
    import(/* @vite-ignore */ url).then(
      (m: { thumbOf: ThumbOf }) => { if (alive) setThumbOf(() => m.thumbOf); },
      () => { if (alive) setThumbOf(null); },
    );
    return () => { alive = false; };
  }, []);
  return thumbOf;
}

function Thumb({ item, thumbOf }: { item: AwItem; thumbOf: ThumbOf | null | undefined }) {
  if (thumbOf) return <span className="record-thumb" aria-hidden="true" dangerouslySetInnerHTML={{ __html: thumbOf(item) }} />;
  const bin = BIN_FRIENDS.find(friend => friend.k === (BIN_OF[item.cat] ?? "general"));
  return (
    <span className="record-thumb" aria-hidden="true">
      {thumbOf === null && (item.spr && hasItemSprite(item.spr) ? <ItemSprite name={item.spr} /> : bin && <BinSprite colors={bin.c} />)}
    </span>
  );
}

export function RecordList({ records }: { records: AwRecord[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const thumbOf = useHomeArt();

  // 창은 아래로 끌면 닫힌다. 목록 위에서 시작한 손짓은 창에 넘기지 않아야 목록이 내려간다.
  useEffect(() => {
    const list = listRef.current;
    const keep = (e: PointerEvent) => e.stopPropagation();
    list?.addEventListener("pointerdown", keep);
    return () => list?.removeEventListener("pointerdown", keep);
  }, [records.length]);

  if (records.length === 0) return <p className="sub-text">아직 배출 기록이 없어요. 홈에서 [배출 완료]를 누르면 여기에 모여요.</p>;
  return (
    <>
      <p className="sub-text record-sum">이 기기에 남은 내 기록이에요. {recordsSum(records)}</p>
      <ul className="record-list" ref={listRef}>
        {records.map(record => {
          const open = openId === record.id;
          return (
            <li key={record.id}>
              <button type="button" className="record-row" aria-expanded={open} onClick={() => setOpenId(open ? null : record.id)}>
                <Thumb item={record.items[0]} thumbOf={thumbOf} />
                <span className="record-name"><strong>{recordTitle(record)}</strong><small>{recordDate(record)}</small></span>
                <span className="record-more">{open ? "접기" : "버린 곳"}</span>
              </button>
              {open && (
                <ul className="record-items">
                  {record.items.map((item, i) => (
                    <li key={i}>
                      <Thumb item={item} thumbOf={thumbOf} />
                      <span className="record-name"><strong>{item.name}</strong><small>{item.material}</small></span>
                      <span>{item.bin || CATS[item.cat].name}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
