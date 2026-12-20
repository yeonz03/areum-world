import type React from "react";
import { MotionConfig } from "framer-motion";
import { TownScreen } from "./features/town/TownScreen";
import { useAppStore } from "./core/featureRegistry";
import { ErrorBoundary } from "./shared/components/ErrorBoundary";
import { AppLogo, TabBar } from "./shared/chrome/AppChrome";

const Toast: React.FC = () => {
  const toast = useAppStore((s) => s.toast);
  if (!toast) return null;
  return (
    <div className="toast-bar" role="status" aria-live="polite" style={{ transform: "translateX(-50%)" }}>
      {toast}
    </div>
  );
};

export const App: React.FC = () => (
  <ErrorBoundary>
    <MotionConfig reducedMotion="user">
      <div className="app-shell">
        <a className="skip-link" href="#main-content">본문 바로가기</a>
        <header className="app-header">
          <div className="hd-inner">
            <div className="brand">
              <AppLogo />
              <h1 className="brand-title">우리 동네</h1>
            </div>
          </div>
        </header>
        <main className="app-main" id="main-content">
          <TownScreen />
        </main>
        <TabBar />
        <Toast />
      </div>
    </MotionConfig>
  </ErrorBoundary>
);

export default App;
