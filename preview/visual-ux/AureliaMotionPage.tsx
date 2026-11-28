// Project Aurelia, Thread 03: the motion kit on made-up data, with buttons to replay each effect and change values.
// No real child, no query. The lead registers the route in main.tsx.
import { lazy, Suspense, useState, type ReactNode } from "react";
import { Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { BUTTON_QUIET, BUTTON_SECONDARY, CARD, CARD_TITLE, LABEL } from "@/components/student/nova/ivory";
import { MOTION_LEVELS, setMotionLevel, useMotionLevel } from "@/components/fx/motion";
import { LivingRing, forgetRing } from "@/components/fx/LivingRing";
import { JourneyPath, forgetJourney, type JourneyStep, type JourneyStepState } from "@/components/fx/JourneyPath";
import { Welcome } from "@/components/fx/Welcome";
import { CountTo, DataReveal, forgetDataReveal } from "@/components/fx/DataReveal";
import { TabIndicator } from "@/components/fx/TabIndicator";
import { Disclosure } from "@/components/fx/Disclosure";
import { Pressable, pressClass } from "@/components/fx/Pressable";

const AchievementReveal = lazy(() => import("@/components/fx/AchievementReveal"));

const JOURNEY_TITLES = ["Unit launch", "Words in the wild", "Grammar step: past simple", "Speaking lab", "Writing a paragraph", "Unit wrap-up"];

function journeySteps(current: number): JourneyStep[] {
  return JOURNEY_TITLES.map((title, i) => {
    const state: JourneyStepState = i < current ? "done" : i === current ? "current" : i === current + 1 ? "next" : "later";
    return { id: `step-${i}`, title, caption: i === current ? "This week" : undefined, state };
  });
}

function Panel({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className={cn(CARD, "space-y-4")}>
      <h2 className={CARD_TITLE}>{title}</h2>
      {children}
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </section>
  );
}

const TABS = ["Overview", "Lessons", "Homework"];

export default function AureliaMotionPage() {
  const level = useMotionLevel();

  // ring
  const [ringValue, setRingValue] = useState(3);
  const [ringKey, setRingKey] = useState(0);
  // journey
  const [current, setCurrent] = useState(2);
  const [journeyKey, setJourneyKey] = useState(0);
  // welcome: a fresh scope each replay, so useFirstArrival says "first"
  const [welcomeRun, setWelcomeRun] = useState(() => Date.now());
  // counts
  const [points, setPoints] = useState(120);
  const [countKey, setCountKey] = useState(0);
  // reveal
  const [revealKey, setRevealKey] = useState(0);
  // tabs and disclosure
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState(false);
  // achievement
  const [achievement, setAchievement] = useState<null | "plain" | "significant">(null);

  return (
    <div data-hec-theme="ivory" className="min-h-screen bg-hec-paper p-6">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className={LABEL}>Motion level</span>
          {MOTION_LEVELS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={level === m}
              onClick={() => setMotionLevel(m)}
              className={cn(level === m ? BUTTON_SECONDARY : BUTTON_QUIET, "px-4")}
            >
              {m}
            </button>
          ))}
        </div>

        <Panel
          title="Welcome"
          actions={
            <button type="button" className={BUTTON_SECONDARY} onClick={() => setWelcomeRun(Date.now())}>
              Replay first arrival
            </button>
          }
        >
          <Welcome
            key={welcomeRun}
            scope={`aurelia-preview-${welcomeRun}`}
            userId="preview"
            mark={<span className="flex h-12 w-12 items-center justify-center rounded-full bg-hec-brass-fill font-display text-hec-h3 text-hec-on-brass">H</span>}
            lines={["Good afternoon,", "Minh Anh"]}
          >
            <p className="text-hec-body text-hec-ink-soft">Two lessons this week. This line is never delayed.</p>
            <button type="button" className={BUTTON_SECONDARY}>Clickable from the first frame</button>
          </Welcome>
        </Panel>

        <Panel
          title="LivingRing"
          actions={
            <>
              <button type="button" className={BUTTON_SECONDARY} onClick={() => setRingValue((v) => Math.max(0, v - 1))}>
                Minus one
              </button>
              <button type="button" className={BUTTON_SECONDARY} onClick={() => setRingValue((v) => Math.min(5, v + 1))}>
                Plus one
              </button>
              <button type="button" className={BUTTON_QUIET} onClick={() => setRingKey((k) => k + 1)}>
                Re-mount (should not replay)
              </button>
              <button
                type="button"
                className={BUTTON_QUIET}
                onClick={() => {
                  forgetRing();
                  setRingKey((k) => k + 1);
                }}
              >
                Forget and replay from 0
              </button>
            </>
          }
        >
          <div key={ringKey} className="flex flex-wrap items-end gap-6">
            {[48, 72, 120, 200].map((size) => (
              <LivingRing
                key={size}
                id={`preview-ring-${size}`}
                value={ringValue}
                max={5}
                size={size}
                complete={ringValue >= 5}
                label={`${ringValue} of 5 lessons this week`}
              >
                <span className={size >= 120 ? "text-hec-h2 font-medium" : "text-hec-caption"}>{ringValue}/5</span>
              </LivingRing>
            ))}
          </div>
          <p className="text-hec-small text-hec-ink-soft">Brass only at 5 of 5, because the page passes complete.</p>
        </Panel>

        <Panel
          title="JourneyPath"
          actions={
            <>
              <button type="button" className={BUTTON_SECONDARY} onClick={() => setCurrent((c) => Math.max(0, c - 1))}>
                Back a step
              </button>
              <button type="button" className={BUTTON_SECONDARY} onClick={() => setCurrent((c) => Math.min(JOURNEY_TITLES.length, c + 1))}>
                Advance a step
              </button>
              <button type="button" className={BUTTON_QUIET} onClick={() => setJourneyKey((k) => k + 1)}>
                Re-mount (should not replay)
              </button>
              <button
                type="button"
                className={BUTTON_QUIET}
                onClick={() => {
                  forgetJourney();
                  setJourneyKey((k) => k + 1);
                }}
              >
                Forget and replay
              </button>
            </>
          }
        >
          <div key={journeyKey} className="space-y-8">
            <div>
              <p className={LABEL}>auto (vertical on a phone, horizontal from sm)</p>
              <JourneyPath id="preview-journey-auto" label="Unit 4 journey" steps={journeySteps(current)} className="mt-3" />
            </div>
            <div>
              <p className={LABEL}>vertical</p>
              <JourneyPath id="preview-journey-vertical" orientation="vertical" label="Unit 4 journey, vertical" steps={journeySteps(current)} className="mt-3" />
            </div>
            <div>
              <p className={LABEL}>marked: each open node shows its step's marker (the level), not its position</p>
              <JourneyPath
                id="preview-journey-marked"
                orientation="vertical"
                label="Level journey, marked"
                steps={[
                  { id: "lv-4", title: "Level 4", state: "done" },
                  { id: "lv-5", title: "Level 5", caption: "You are here", state: "current" },
                  { id: "lv-6", title: "Level 6", caption: "180 XP to go", state: "next", marker: 6 },
                  { id: "lv-7", title: "Level 7", state: "later", marker: 7 },
                ]}
                className="mt-3"
              />
            </div>
          </div>
        </Panel>

        <Panel
          title="CountTo"
          actions={
            <>
              <button type="button" className={BUTTON_SECONDARY} onClick={() => setPoints((p) => p + 30)}>
                Add 30 points
              </button>
              <button type="button" className={BUTTON_QUIET} onClick={() => setCountKey((k) => k + 1)}>
                Re-mount (should not replay)
              </button>
            </>
          }
        >
          <div key={countKey} className="flex flex-wrap gap-8">
            <div>
              <p className={LABEL}>points</p>
              <p className="text-hec-h1 font-medium text-hec-ink">
                <CountTo id="preview-points" kind="points" value={points} />
              </p>
            </div>
            <div>
              <p className={LABEL}>percent</p>
              <p className="text-hec-h1 font-medium text-hec-ink">
                <CountTo id="preview-percent" kind="percent" value={Math.min(100, Math.round(points / 3))} />
              </p>
            </div>
          </div>
        </Panel>

        <Panel
          title="DataReveal"
          actions={
            <button
              type="button"
              className={BUTTON_SECONDARY}
              onClick={() => {
                forgetDataReveal();
                setRevealKey((k) => k + 1);
              }}
            >
              Replay (scroll it into view)
            </button>
          }
        >
          <p className="text-hec-small text-hec-ink-soft">Scroll down: each block opens once, at 30 % in view.</p>
          <div className="h-[60vh]" aria-hidden="true" />
          <div key={revealKey} className="grid gap-4 sm:grid-cols-2">
            <DataReveal id="preview-reveal-bottom">
              <div className="rounded-hec-md border border-hec-line bg-hec-sunken p-6">
                <p className={LABEL}>from the bottom</p>
                <p className="mt-2 text-hec-body text-hec-ink">Attendance this term: 18 of 20 lessons.</p>
              </div>
            </DataReveal>
            <DataReveal id="preview-reveal-left" from="left">
              <div className="rounded-hec-md border border-hec-line bg-hec-sunken p-6">
                <p className={LABEL}>from the left</p>
                <p className="mt-2 text-hec-body text-hec-ink">Words learnt: 142.</p>
              </div>
            </DataReveal>
          </div>
        </Panel>

        <Panel title="TabIndicator, Disclosure, Pressable">
          <div role="tablist" aria-label="Preview tabs" className="flex gap-2 border-b border-hec-line">
            {TABS.map((t, i) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === i}
                onClick={() => setTab(i)}
                className={cn(
                  "relative min-h-hec-target px-4 text-hec-small font-medium",
                  tab === i ? "text-hec-ink" : "text-hec-ink-soft",
                )}
              >
                {t}
                <TabIndicator layoutId="preview-tabs" active={tab === i} />
              </button>
            ))}
          </div>
          <div>
            <button
              type="button"
              aria-expanded={open}
              aria-controls="preview-disclosure"
              onClick={() => setOpen((o) => !o)}
              className={cn(BUTTON_SECONDARY, pressClass)}
            >
              {open ? "Hide details" : "Show details"}
            </button>
            <Disclosure id="preview-disclosure" open={open}>
              <div className="pt-3 text-hec-body text-hec-ink-soft">
                The content stays in the DOM and is inert while closed.{" "}
                <a href="#preview-disclosure" className="text-hec-brass underline">
                  A link you cannot tab to while closed
                </a>
              </div>
            </Disclosure>
          </div>
          <Pressable className={BUTTON_SECONDARY}>Pressable button</Pressable>
        </Panel>

        <Panel
          title="AchievementReveal"
          actions={
            <>
              <button type="button" className={BUTTON_SECONDARY} onClick={() => setAchievement("plain")}>
                Show
              </button>
              <button type="button" className={BUTTON_SECONDARY} onClick={() => setAchievement("significant")}>
                Show significant (particles at full)
              </button>
            </>
          }
        >
          <p className="text-hec-small text-hec-ink-soft">Close, Escape or a tap outside; focus returns to the button.</p>
        </Panel>
      </div>

      <Suspense fallback={null}>
        {achievement && (
          <AchievementReveal
            open
            onClose={() => setAchievement(null)}
            name={achievement === "significant" ? "Level 5 reached" : "Ten words mastered"}
            description={achievement === "significant" ? "Every point you earned in class counted." : "You reviewed them three days in a row."}
            icon={<Trophy className="h-10 w-10" aria-hidden="true" />}
            xp={achievement === "significant" ? 250 : 40}
            significant={achievement === "significant"}
          />
        )}
      </Suspense>
    </div>
  );
}
