import type { Language } from "@du-menu-scan/shared";
import { WifiOff } from "lucide-react";
import { useTranslation } from "react-i18next";

import { isCachedMenuFromOtherDate, isValidIsoDate } from "../lib/menuCache";

function formatBannerDate(isoDate: string, lang: Language): string {
  const trimmed = isoDate.trim();
  if (!isValidIsoDate(trimmed)) return trimmed;
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  try {
    return new Intl.DateTimeFormat(lang, {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(parsed);
  } catch {
    return trimmed;
  }
}

export interface OfflineBannerProps {
  menuDate?: string | null;
  lang: Language;
  onRetry?: () => void;
}

export function OfflineBanner({ menuDate, lang, onRetry }: OfflineBannerProps) {
  const { t } = useTranslation();

  const isOlderDate =
    Boolean(menuDate) && isValidIsoDate(menuDate) && isCachedMenuFromOtherDate({ date: menuDate });

  return (
    <div
      role="status"
      data-testid="offline-banner"
      className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-muted p-3 text-sm font-medium text-ink"
    >
      <div className="flex items-start gap-2">
        <WifiOff
          size={20}
          strokeWidth={2}
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-ink-muted"
        />
        <div className="min-w-0 space-y-0.5">
          <p>{t("menu.offline")}</p>
          {isOlderDate && menuDate ? (
            <p data-testid="offline-older-date" className="text-ink-muted">
              {t("menu.offlineOlderDate", {
                date: formatBannerDate(menuDate, lang),
                defaultValue: "Showing saved menu from {{date}}.",
              })}
            </p>
          ) : null}
        </div>
      </div>

      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md border border-line bg-surface px-3 text-sm font-semibold text-brand hover:bg-brand-soft"
        >
          {t("common.retry")}
        </button>
      ) : null}
    </div>
  );
}
