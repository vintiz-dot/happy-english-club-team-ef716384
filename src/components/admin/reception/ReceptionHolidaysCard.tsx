/**
 * Admin > Reception > The screen: Automatic 22-Holiday Season Map & 1-Click Live Preview.
 *
 * Shows what seasonal world is live on the Reception TV today in Hanoi (UTC+7),
 * the next upcoming celebrations, and the complete 22-holiday season map grouped
 * by season with 1-click Peak / Build-up / Return preview links opening in a new tab.
 */
import { useMemo, useState } from "react";
import { CalendarDays, ExternalLink, Sparkles } from "lucide-react";
import { Section, StatusBadge } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import {
  HOLIDAY_GROUP_LABEL,
  HOLIDAY_PHASE_LABEL,
  HOLIDAY_TIER_SHORT,
  hanoiTodayYmd,
  holidayPreviewUrl,
  resolveHolidayForDate,
  seasonMapForYear,
  upcomingHolidays,
  type HolidayGroup,
  type HolidayTier,
} from "@/lib/receptionHolidays";

const GROUP_ORDER: HolidayGroup[] = ["winter", "spring", "summer", "autumn", "harvest"];

function tierTone(tier: HolidayTier): "brass" | "success" | "neutral" {
  if (tier === 1) return "brass";
  if (tier === 2) return "success";
  return "neutral";
}

export default function ReceptionHolidaysCard({ enabled }: { enabled: boolean }) {
  const todayYmd = useMemo(() => hanoiTodayYmd(), []);
  const currentYear = Number(todayYmd.slice(0, 4)) || 2026;
  // In late December (once only Christmas remains in the current year), default the full 22-holiday map to the
  // upcoming year while still offering the current year and year+2 one click away.
  const defaultMapYear = todayYmd.slice(5, 7) === "12" && Number(todayYmd.slice(8, 10)) >= 10 ? currentYear + 1 : currentYear;
  const [mapYear, setMapYear] = useState<number>(defaultMapYear);

  const active = useMemo(() => resolveHolidayForDate(todayYmd), [todayYmd]);
  const upcoming = useMemo(() => upcomingHolidays(todayYmd, 4), [todayYmd]);
  const yearRows = useMemo(() => seasonMapForYear(mapYear, todayYmd), [mapYear, todayYmd]);

  const yearChoices = [currentYear, currentYear + 1, currentYear + 2];

  return (
    <Section
      title="Seasonal & holiday celebrations"
      description="The reception TV adapts on its own across 22 Vietnamese and international holidays on Hanoi's calendar — bespoke artwork, stage light, class drop-off ribbons and ticker blessings. Preview any holiday screen in one click."
      action={
        <StatusBadge tone={enabled ? (active ? "brass" : "success") : "neutral"}>
          {!enabled
            ? "Switched off in Sections"
            : active
              ? `Live today · ${active.window.nameEn}`
              : "Auto-adapting · Quiet day"}
        </StatusBadge>
      }
    >
      <div className="space-y-6">
        {/* Active Today in Hanoi + Next Up */}
        <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
          <div className="rounded-hec-md border border-hec-line bg-hec-sunken p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
                <Sparkles className="h-3.5 w-3.5 text-hec-brass" aria-hidden /> Active today in Hanoi ({todayYmd})
              </p>
              {active && (
                <StatusBadge tone={tierTone(active.tier)}>{HOLIDAY_TIER_SHORT[active.tier]}</StatusBadge>
              )}
            </div>

            {active ? (
              <div className="mt-3 space-y-3">
                <div>
                  <h3 className="text-hec-h3 text-hec-ink">
                    {active.window.nameEn} · {active.phaseLabel} · {active.window.windowShort}
                  </h3>
                  <p lang="vi" className="mt-0.5 text-hec-small font-medium text-hec-ink-soft">
                    {active.window.nameVi}
                    {active.window.lunarYearNameVi
                      ? ` · Xuân ${active.window.lunarYearNameVi} (${active.window.lunarAnimalEn})`
                      : ""}
                    {active.isOngTaoWeek ? " · Tuần Ông Công Ông Táo (23 tháng Chạp)" : ""}
                  </p>
                </div>
                <p className="text-hec-small text-hec-ink-soft">
                  {active.window.worldSummary}. Day{" "}
                  <span className="tabular-nums font-medium text-hec-ink">{active.dayOfSeason}</span> of{" "}
                  <span className="tabular-nums font-medium text-hec-ink">{active.totalDays}</span>
                  {active.phase === "buildup" && active.daysToPeak > 0
                    ? ` (${active.daysToPeak} ${active.daysToPeak === 1 ? "day" : "days"} until peak celebration)`
                    : ""}
                  .
                </p>
                {!enabled && (
                  <p className="text-hec-small font-medium text-hec-warn">
                    Seasonal celebrations are currently unticked under "Sections that play" below, so the TV is holding its normal loop.
                  </p>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" asChild>
                    <a href={holidayPreviewUrl(active.id, active.phase)} target="_blank" rel="noreferrer">
                      Preview today&apos;s live phase ({active.phaseLabel})
                      <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden />
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </Button>
                  {active.phase !== "peak" && (
                    <Button size="sm" variant="outline" asChild>
                      <a href={holidayPreviewUrl(active.id, "peak")} target="_blank" rel="noreferrer">
                        Preview Peak
                        <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden />
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </Button>
                  )}
                  {active.window.hasReturnPhase && active.phase !== "return" && (
                    <Button size="sm" variant="outline" asChild>
                      <a href={holidayPreviewUrl(active.id, "return")} target="_blank" rel="noreferrer">
                        Preview Return
                        <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden />
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-1.5">
                <h3 className="text-hec-h3 text-hec-ink">Everyday HEC stage today</h3>
                <p className="text-hec-small text-hec-ink-soft">
                  Today falls between holiday windows, so the reception TV runs its everyday navy-and-brass stage and switches automatically as soon as the next celebration window opens.
                </p>
              </div>
            )}
          </div>

          <div className="rounded-hec-md border border-hec-line bg-hec-surface p-4">
            <p className="flex items-center gap-1.5 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden /> Next up on the reception TV
            </p>
            <ul className="mt-3 divide-y divide-hec-line">
              {upcoming.map((w) => (
                <li key={`${w.id}:${w.year}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="truncate text-sm font-medium text-hec-ink">
                      {w.nameEn}{" "}
                      <span lang="vi" className="font-normal text-hec-ink-soft">
                        · {w.nameVi}
                      </span>
                    </p>
                    <p className="text-hec-small tabular-nums text-hec-ink-soft">
                      {w.windowFull}
                      {w.lunarYearNameVi ? ` · ${w.lunarYearNameVi}` : ""}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" asChild>
                    <a href={holidayPreviewUrl(w.id, "peak")} target="_blank" rel="noreferrer">
                      Preview
                      <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden />
                      <span className="sr-only"> {w.nameEn} (opens in a new tab)</span>
                    </a>
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Complete 22-Holiday Season Map */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-hec-h3 text-hec-ink">Full 22-holiday season map ({mapYear})</h3>
              <p className="text-hec-small text-hec-ink-soft">
                Exact Hanoi dates (lunar holidays resolved for UTC+7). When two windows overlap, Tier 1 overrides Tier 2 and Tier 3 automatically.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Choose calendar year">
              {yearChoices.map((y) => (
                <Button
                  key={y}
                  type="button"
                  size="sm"
                  variant={mapYear === y ? "default" : "outline"}
                  onClick={() => setMapYear(y)}
                >
                  {y}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-5">
            {GROUP_ORDER.map((group) => {
              const items = yearRows.filter((r) => r.window.group === group);
              if (!items.length) return null;
              const heading = HOLIDAY_GROUP_LABEL[group];
              return (
                <div key={group} className="rounded-hec-md border border-hec-line bg-hec-surface">
                  <div className="border-b border-hec-line bg-hec-sunken px-4 py-3">
                    <h4 className="text-sm font-semibold text-hec-ink">{heading.title}</h4>
                    <p className="text-hec-small text-hec-ink-soft">{heading.subtitle}</p>
                  </div>
                  <ul className="divide-y divide-hec-line">
                    {items.map(({ window: w, status, activePhase }) => (
                      <li
                        key={`${w.id}:${w.year}`}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3"
                      >
                        <div className="min-w-0 flex-1 basis-64 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-hec-ink">{w.nameEn}</span>
                            <span lang="vi" className="text-hec-small text-hec-ink-soft">
                              {w.nameVi}
                              {w.lunarYearNameVi ? ` (${w.lunarYearNameVi})` : ""}
                            </span>
                            <StatusBadge tone={tierTone(w.tier)}>{HOLIDAY_TIER_SHORT[w.tier]}</StatusBadge>
                            {status === "active" && activePhase && (
                              <StatusBadge tone="success">
                                Active now · {HOLIDAY_PHASE_LABEL[activePhase]}
                              </StatusBadge>
                            )}
                          </div>
                          <p className="text-hec-small text-hec-ink-soft">
                            <span className="tabular-nums font-medium text-hec-ink">{w.windowShort}</span>
                            {" · "}
                            Peak{" "}
                            <span className="tabular-nums">
                              {w.peakStartYmd === w.peakEndYmd
                                ? w.peakStartYmd.slice(5)
                                : `${w.peakStartYmd.slice(5)}..${w.peakEndYmd.slice(5)}`}
                            </span>
                            {w.ongTaoYmd ? ` · Ông Táo ${w.ongTaoYmd.slice(5)}` : ""}
                            {" · "}
                            {w.worldSummary}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button size="sm" variant="outline" asChild>
                            <a href={holidayPreviewUrl(w.id, "buildup")} target="_blank" rel="noreferrer">
                              Build-up
                              <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden />
                              <span className="sr-only"> preview for {w.nameEn} (opens in a new tab)</span>
                            </a>
                          </Button>
                          <Button size="sm" variant={status === "active" ? "default" : "outline"} asChild>
                            <a href={holidayPreviewUrl(w.id, "peak")} target="_blank" rel="noreferrer">
                              Peak preview
                              <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden />
                              <span className="sr-only"> for {w.nameEn} (opens in a new tab)</span>
                            </a>
                          </Button>
                          {w.hasReturnPhase && (
                            <Button size="sm" variant="outline" asChild>
                              <a href={holidayPreviewUrl(w.id, "return")} target="_blank" rel="noreferrer">
                                Return
                                <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden />
                                <span className="sr-only"> preview for {w.nameEn} (opens in a new tab)</span>
                              </a>
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Section>
  );
}
