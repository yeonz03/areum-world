import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { autoLocate } from "@/domain/autoLocate";
import {
  createLocationFlow, LATER_KEY, locationPromptState, type LocationPermission, type LocationPrompt,
} from "@/domain/locateUser";

const AGREED_KEY = "areum.location.agreed";
const session = (key: string) => { try { return sessionStorage.getItem(key) === "1"; } catch { return false; } };

export function LocationButton({ locating, retry, measure, manual, request, onSettled }: {
  locating: boolean; retry: boolean; measure: (auto?: boolean) => void; manual: () => void;
  /** 0이면 들어왔을 때 한 번 알아서 찾고, 지도에서 [내 위치 찾기]를 누를 때마다 1씩 는다. */
  request: number; onSettled: () => void;
}) {
  const [isPhone] = useState(() => window.matchMedia?.("(pointer: coarse)").matches ||
    /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
  const [permission, setPermission] = useState<LocationPermission>("unknown");
  const [flow] = useState(createLocationFlow);
  const [dialog, setDialog] = useState<LocationPrompt>("none");
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const title = useId();

  useEffect(() => {
    if (!isPhone || !navigator.permissions?.query) return;
    let active = true;
    let status: PermissionStatus | undefined;
    const update = () => {
      if (!status) return;
      setPermission(status.state);
      setDialog(current => current === "none" ? current : status?.state === "denied" ? "denied-help" : "ask");
    };
    void navigator.permissions.query({ name: "geolocation" }).then(result => {
      if (!active) return;
      status = result;
      update();
      status.addEventListener("change", update);
    }).catch(() => setPermission("unknown"));
    return () => {
      active = false;
      status?.removeEventListener("change", update);
    };
  }, [isPhone]);

  useEffect(() => {
    let active = true;
    const asked = navigator.permissions?.query({ name: "geolocation" }).then(({ state }) => state);
    void (asked ?? Promise.resolve("unknown" as const)).catch(() => "unknown" as const).then(state => {
      if (!active) return;
      if (request > 0) return setDialog(flow.start(locationPromptState({ isPhone, permission: state }), measure));
      const next = autoLocate({ isPhone, permission: state, agreed: session(AGREED_KEY), later: session(LATER_KEY), hasPosition: retry });
      if (next === "measure") measure(true);
      else if (next === "ask") setDialog(flow.start("ask", measure));
      else onSettled();
    });
    return () => { active = false; };
  }, [request]);

  const open = dialog !== "none";
  useLayoutEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    const opener = trigger.current;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      document.body.style.overflow = previous;
      opener?.focus({ preventScroll: true });
    };
  }, [open]);

  function choose(action: Parameters<typeof flow.choose>[0]) {
    setDialog("none");
    if (action !== "measure") onSettled();
    else try { sessionStorage.setItem(AGREED_KEY, "1"); } catch { /* private mode */ }
    flow.choose(action, measure, manual);
  }

  return <>
    <button ref={trigger} type="button" className="btn pri" aria-disabled={locating}
      onClick={() => {
        if (!locating) setDialog(flow.start(locationPromptState({ isPhone, permission }), measure));
      }}>
      {locating ? "측정 중…" : retry ? "다시 측정" : "내 위치 찾기"}
    </button>
    {open && createPortal(
      <div className="qmodal-backdrop" onClick={event => {
        if (event.target === event.currentTarget) choose("close");
      }}>
        <div ref={panel} tabIndex={-1} className="qmodal-box location-permission" role="dialog"
          aria-modal="true" aria-labelledby={title} onKeyDown={event => {
            if (event.key === "Escape") {
              event.stopPropagation();
              choose("close");
            }
            if (event.key !== "Tab") return;
            const buttons = event.currentTarget.querySelectorAll("button");
            const first = buttons[0], last = buttons[buttons.length - 1];
            if (event.shiftKey && (event.target === first || event.target === panel.current)) {
              event.preventDefault();
              last.focus();
            } else if (!event.shiftKey && event.target === last) {
              event.preventDefault();
              first.focus();
            }
          }}>
          <h2 id={title} className="qmodal-title">{dialog === "ask" ? "가까운 분리수거통을 찾으려면 위치가 필요해요" : "설정에서 위치를 허용해 주세요"}</h2>
          {dialog === "ask" && <div>현재 위치로 기기에서 수거함까지의 거리를 계산해요. 이 앱은 측정한 좌표를 저장하지 않아요. 수거함을 눌러 걸어가는 길을 볼 때만 외부 길찾기 서비스에 내 위치를 보내요. 기기에서 위치를 찾지 못하면 외부 서비스로 IP 기반 위치를 추정할 수 있어요.</div>}
          <div className="qmodal-actions">
            <button type="button" className="btn pri" onClick={() => choose("measure")}>
              {dialog === "ask" ? "위치 허용하고 찾기" : "다시 시도"}
            </button>
            <button type="button" className="btn" onClick={() => choose("manual")}>서울 지도에서 직접 찍기</button>
            <button type="button" className="btn" onClick={() => choose(dialog === "ask" ? "later" : "close")}>
              {dialog === "ask" ? "나중에" : "닫기"}
            </button>
          </div>
        </div>
      </div>, document.body)}
  </>;
}
