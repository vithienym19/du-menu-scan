import { RefreshCw, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useRegisterSW } from "virtual:pwa-register/react";

export function PwaUpdatePrompt() {
  const { t } = useTranslation();
  const registrationRef = useRef<ServiceWorkerRegistration | undefined>(undefined);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      registrationRef.current = registration;
    },
  });

  useEffect(() => {
    const handleOnline = () => {
      void registrationRef.current?.update();
    };
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  if (!needRefresh) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="pwa-update-prompt"
      className="fixed inset-x-0 bottom-0 z-40 px-4 pb-4"
    >
      <div className="mx-auto flex w-full max-w-app items-center justify-between gap-3 rounded-lg border border-line bg-surface p-3 shadow-sheet">
        <div className="flex min-w-0 items-center gap-2 text-sm font-medium text-ink">
          <RefreshCw size={20} strokeWidth={2} aria-hidden="true" className="shrink-0 text-brand" />
          <span>{t("pwa.updateAvailable", { defaultValue: "A new version is available." })}</span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void updateServiceWorker(true)}
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-3 text-sm font-semibold text-surface hover:bg-brand-strong"
          >
            {t("pwa.updateAction", { defaultValue: "Update" })}
          </button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            aria-label={t("common.close")}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-line bg-surface text-ink hover:bg-surface-muted"
          >
            <X size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
