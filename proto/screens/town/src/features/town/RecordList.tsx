import { useEffect, useState } from "react";
import { useAwRecords } from "@/core/useAwStorage";
import type { AwItem } from "@/domain/awData";
import { CATS } from "@/domain/kb";
import { byDate, recordsSum } from "@/domain/recordList";
import { BIN_FRIENDS, BIN_OF, BinSprite, hasItemSprite, ItemSprite } from "@/shared/pixel/sprites";
import "./records.css";

type ThumbOf = (item: AwItem) => string;

/** 버린 쓰레기 그림은 홈의 item-art.js 하나로 관리한다. 못 읽으면(null) 우리 동네 그림을 쓴다. */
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

/** 전체 배출내역 화면: 이 기기의 배출 기록을 날짜별로 모두 보여 준다. */
export function RecordList() {
  const { records } = useAwRecords();
  const thumbOf = useHomeArt();
  if (records.length === 0) return <p className="sub-text">아직 배출 기록이 없어요. 홈에서 [배출 완료]를 누르면 여기에 모여요.</p>;
  return (
    <div className="records">
      <p className="sub-text">이 기기에 남은 내 기록이에요. {recordsSum(records)}</p>
      {byDate(records).map(({ key, date, items }) => (
        <section key={key} aria-labelledby={`day-${key}`}>
          <h2 id={`day-${key}`}>{date}</h2>
          <ul>
            {items.map((item, i) => (
              <li key={i}>
                <Thumb item={item} thumbOf={thumbOf} />
                <span className="record-name"><strong>{item.name}</strong><span>버린 곳: {item.bin || CATS[item.cat].name}</span></span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
