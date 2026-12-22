import { useCallback, useEffect, useRef, useState } from "react";
import { growStep, SEEN_KEY, seenFrom } from "@/domain/townGrowth";

const FIRST_MS = 700;
const STEP_MS = 520;
const NEWS_MS = 7_000;

function readSeen(): string | null {
  try { return localStorage.getItem(SEEN_KEY); } catch { return null; }
}

/** 지난번에 우리 동네를 본 뒤로 버린 만큼, 지도가 준비되면 한 그루씩 자라게 한다. */
export function useGrowth(disposals: number) {
  const [shown, setShown] = useState(() => seenFrom(readSeen(), disposals));
  const [from, setFrom] = useState(shown);
  const [ready, setReady] = useState(false);
  const start = useCallback(() => setReady(true), []);
  const first = useRef(true);

  useEffect(() => {
    if (!ready) return;
    if (shown > disposals) {
      setShown(disposals);
      setFrom(disposals);
      return;
    }
    if (shown < disposals) {
      const timer = setTimeout(() => {
        first.current = false;
        setShown(growStep(shown, disposals, disposals - from));
      }, first.current ? FIRST_MS : STEP_MS);
      return () => clearTimeout(timer);
    }
    first.current = true;
    try { localStorage.setItem(SEEN_KEY, String(disposals)); } catch { /* 저장이 막힌 브라우저에서는 다음에 다시 보여 준다 */ }
    if (from === disposals) return;
    const timer = setTimeout(() => setFrom(disposals), NEWS_MS);
    return () => clearTimeout(timer);
  }, [ready, shown, disposals, from]);

  return { shown, from, gained: shown - from, start };
}
