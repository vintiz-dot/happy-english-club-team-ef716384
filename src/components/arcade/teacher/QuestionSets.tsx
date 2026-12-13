/**
 * The teacher's question sets on /teacher/games (owner, 11 Dec 2026: "the teacher uploads a spreadsheet of
 * questions", "include the template for teachers to download", "correct answers ... and explanation to answers").
 *
 * A sheet is read in the browser (sheet.ts), every problem is listed with its row number in plain words, and
 * nothing is kept until the teacher presses Save. A set that is removed is taken off the list, not deleted.
 */
import { useRef, useState } from "react";
import { Compass, Download, FileSpreadsheet, Upload } from "lucide-react";
import { FOCUS } from "@/components/aurelia/shared";
import { BADGE_NEUTRAL, BADGE_WARN, BUTTON_BRASS, BUTTON_QUIET, BUTTON_SECONDARY, CARD } from "@/components/student/nova/ivory";
import { MysteryStudio } from "./MysteryStudio";
import { readText, toRows, withoutExplanation, type SheetResult } from "@/lib/arcade/sheet";
import {
  MASTER_TEMPLATE_FILENAME,
  buildMasterCustomTemplateXlsx,
  parseCustomConfig,
  readMasterWorkbookXlsx,
  summarizeCustomConfig,
  type CustomGameConfig,
} from "@/lib/arcade/customTemplate";
import { buildModeTemplateXlsx, modeTemplateFit, templateSpecFor } from "@/lib/arcade/templates";
import { TYPE_LABEL, type QType, type Question, type QuestionSet } from "@/lib/arcade/types";
import { cn } from "@/lib/utils";

export const TEMPLATE = "/arcade/hushbreakers-question-template.xlsx";
const FIELD = cn("min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-body text-hec-ink", FOCUS);

interface Draft { title: string; result: SheetResult; custom: CustomGameConfig | null; replaces: QuestionSet | null }

export interface QuestionSetsProps {
  sets: QuestionSet[];
  /** false while the database has no place for sets yet: a sheet can still be read and played on this visit */
  canSave: boolean;
  /** the currently selected game mode on the Games page, used to tailor the downloaded template */
  selectedMode?: { id: string; name: string };
  onSave: (set: { id?: string; title: string; questions: Question[]; custom?: Record<string, unknown> | null }) => Promise<void>;
  onRename: (id: string, title: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}

const kinds = (qs: Question[]) => {
  const n = new Map<QType, number>();
  for (const q of qs) n.set(q.type, (n.get(q.type) ?? 0) + 1);
  return [...n].map(([t, c]) => `${c} ${TYPE_LABEL[t]}`).join(", ");
};

/** The set as a .csv that Excel and Google Sheets open with every letter intact. */
export function csvOf(questions: Question[]): string {
  const cell = (c: string) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
  return "﻿" + toRows(questions).map((r) => r.map(cell).join(",")).join("\r\n");
}

function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function download(name: string, text: string) {
  downloadBlob(name, new Blob([text], { type: "text/csv;charset=utf-8" }));
}

export function QuestionSets(p: QuestionSetsProps) {
  const file = useRef<HTMLInputElement | null>(null);
  const replacing = useRef<QuestionSet | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const read = async (f: File) => {
    setSaid(""); setBusy(true);
    try {
      if (/\.xlsx$/i.test(f.name)) {
        const master = await readMasterWorkbookXlsx(await f.arrayBuffer());
        const fallbackTitle = f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 120);
        setDraft({
          title: replacing.current?.title ?? master.suggestedTitle ?? fallbackTitle,
          result: master,
          custom: master.custom,
          replaces: replacing.current,
        });
      } else if (/\.xls$/i.test(f.name)) {
        throw new Error("This is an old Excel file (.xls). Open it and save it as .xlsx, then choose it again.");
      } else {
        const result = readText(await f.text());
        setDraft({
          title: replacing.current?.title ?? f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 120),
          result,
          custom: null,
          replaces: replacing.current,
        });
      }
      setPasting(false);
    } catch (e) {
      setSaid(e instanceof Error ? e.message : "This file could not be read.");
    } finally {
      setBusy(false); replacing.current = null;
      if (file.current) file.current.value = "";
    }
  };

  const act = async (work: () => Promise<void>, done: string) => {
    setBusy(true); setSaid("");
    try { await work(); setSaid(done); } catch (e) { setSaid(e instanceof Error ? e.message : "That did not work. Try once more."); } finally { setBusy(false); }
  };

  const spec = templateSpecFor(p.selectedMode?.id);
  const modeLabel = p.selectedMode?.name || spec.label;

  const downloadMasterTemplate = async () => {
    setBusy(true); setSaid("");
    try {
      const bytes = await buildMasterCustomTemplateXlsx(modeLabel);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      downloadBlob(MASTER_TEMPLATE_FILENAME, new Blob([copy], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    } catch (e) {
      setSaid(e instanceof Error ? e.message : "Could not build the master template.");
    } finally {
      setBusy(false);
    }
  };

  const downloadModeTemplate = async () => {
    setBusy(true); setSaid("");
    try {
      const bytes = await buildModeTemplateXlsx(spec.modeId);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      downloadBlob(spec.filename, new Blob([copy], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    } catch (e) {
      setSaid(e instanceof Error ? e.message : "Could not build the template.");
    } finally {
      setBusy(false);
    }
  };

  // a sheet with no question rows at all has one line to say so, which is not "a row left out"
  const left = draft && draft.result.rows > 0 ? draft.result.problems.filter((x) => !x.kept).length : 0;
  return (
    <section className="space-y-4" aria-labelledby="arcade-sets-title">
      <div>
        <h2 id="arcade-sets-title" className="font-display text-hec-h3 font-medium text-hec-ink">Your questions</h2>
        <p className="mt-1 max-w-3xl text-hec-small text-hec-ink-soft">
          Template for <span className="font-medium text-hec-ink">{modeLabel}</span>: {spec.summary}
        </p>
      </div>
      <input ref={file} type="file" accept=".xlsx,.csv,.tsv,.txt" className="sr-only" aria-label="Choose a spreadsheet of questions" data-arcade-file
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); }} />
      <div className="flex flex-wrap gap-3">
        <button type="button" className={BUTTON_BRASS} disabled={busy} onClick={() => { replacing.current = null; file.current?.click(); }}><Upload className="h-5 w-5" aria-hidden="true" />Upload a spreadsheet</button>
        <button type="button" className={BUTTON_SECONDARY} disabled={busy} onClick={() => { void downloadMasterTemplate(); }} data-arcade-master-template>
          <Download className="h-5 w-5" aria-hidden="true" />Master custom game template (filled)
        </button>
        <button type="button" className={BUTTON_SECONDARY} disabled={busy} onClick={() => { void downloadModeTemplate(); }} data-arcade-mode-template={spec.modeId}>
          <Download className="h-5 w-5" aria-hidden="true" />{modeLabel} questions template
        </button>
        <button type="button" className={BUTTON_SECONDARY} disabled={busy} onClick={() => { setStudioOpen((v) => !v); setDraft(null); setPasting(false); }} data-arcade-mystery-studio>
          <Compass className="h-5 w-5" aria-hidden="true" />{studioOpen ? "Hide Mystery Case Studio" : "Build custom mystery case"}
        </button>
        <button type="button" className={BUTTON_QUIET} disabled={busy} onClick={() => { setPasting((v) => !v); setDraft(null); setStudioOpen(false); }}>Paste rows</button>
        <a className={BUTTON_QUIET} href={TEMPLATE} download data-arcade-template>All-games template</a>
      </div>

      {studioOpen && !draft && (
        <MysteryStudio
          canSave={p.canSave}
          onSave={async (set) => {
            await p.onSave(set);
            setSaid(p.canSave ? "Custom mystery saved! Pick it in Case Files or The Midnight Guest to play." : "Custom mystery ready to play on this visit.");
            setStudioOpen(false);
          }}
          onClose={() => setStudioOpen(false)}
        />
      )}

      {pasting && !draft && (
        <div className={cn(CARD, "space-y-3")}>
          <label className="block text-hec-small font-medium text-hec-ink" htmlFor="arcade-paste">Copy the rows in Excel or Google Sheets, header row included, and paste them here</label>
          <textarea id="arcade-paste" value={pasted} onChange={(e) => setPasted(e.target.value)} rows={6} spellCheck={false}
            className={cn("w-full rounded-hec-md border border-hec-line-strong bg-hec-raised p-3 font-mono text-hec-small text-hec-ink", FOCUS)} />
          <button type="button" className={BUTTON_SECONDARY} disabled={!pasted.trim()} onClick={() => setDraft({ title: "My questions", result: readText(pasted), custom: null, replaces: null })}>Read these rows</button>
        </div>
      )}

      {draft && (
        <div className={cn(CARD, "space-y-4")} data-arcade-draft>
          <p className="text-hec-body font-medium text-hec-ink" role="status">
            {draft.result.questions.length === 0 ? "No question could be read from this sheet." : `${draft.result.questions.length} ${draft.result.questions.length === 1 ? "question is" : "questions are"} ready.`}
            {left > 0 && ` ${left} ${left === 1 ? "row was" : "rows were"} left out.`}
          </p>
          {draft.result.problems.length > 0 && (
            <ul className="max-h-64 space-y-2 overflow-auto text-hec-small text-hec-ink" aria-label="What to check in the sheet">
              {draft.result.problems.map((x, i) => (
                <li key={i} className="flex flex-wrap items-baseline gap-2">
                  {draft.result.rows > 0 && <span className={x.kept ? BADGE_NEUTRAL : BADGE_WARN}>Row {x.row}{x.kept ? "" : ": left out"}</span>}
                  <span className="min-w-0 flex-1">{x.message}</span>
                </li>
              ))}
            </ul>
          )}
          {draft.result.questions.length > 0 && (
            <>
              <p className="text-hec-small text-hec-ink-soft">{kinds(draft.result.questions)}. First: “{draft.result.questions[0].q}”</p>
              <p className="text-hec-small text-hec-ink">{modeTemplateFit(spec.modeId, draft.result.questions).note}</p>
              {draft.custom && summarizeCustomConfig(draft.custom).length > 0 && (
                <div className="rounded-hec-md border border-hec-line-strong bg-hec-sunken/70 p-3 text-hec-small text-hec-ink">
                  <p className="font-semibold">Custom game configuration loaded from template:</p>
                  <ul className="mt-1 list-disc pl-5 text-hec-ink-soft">
                    {summarizeCustomConfig(draft.custom).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <label className="block text-hec-small font-medium text-hec-ink" htmlFor="arcade-set-title">Name of this set</label>
                <input id="arcade-set-title" className={cn(FIELD, "mt-1 max-w-xl")} maxLength={120} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              </div>
            </>
          )}
          <div className="flex flex-wrap gap-3">
            {draft.result.questions.length > 0 && (
              <button type="button" className={BUTTON_BRASS} disabled={busy || !draft.title.trim()} data-arcade-save
                onClick={() => void act(async () => { await p.onSave({ id: draft.replaces?.id, title: draft.title, questions: draft.result.questions, custom: draft.custom as unknown as Record<string, unknown> | null }); setDraft(null); setPasted(""); },
                  p.canSave ? "Saved. It is in the list below and in every game's list of sets." : "Ready to play on this visit. It is not kept yet: saving starts with the next update of the app.")}>
                {draft.replaces ? "Replace the old questions" : p.canSave ? "Save this set" : "Use this set now"}
              </button>
            )}
            <button type="button" className={BUTTON_QUIET} onClick={() => setDraft(null)}>{draft.result.questions.length ? "Cancel" : "Close"}</button>
          </div>
        </div>
      )}
      {said && <p role="status" className="text-hec-small text-hec-ink">{said}</p>}

      {p.sets.length === 0 ? (
        <p className="text-hec-small text-hec-ink-soft">No set of your own yet. The two sample sets are there to try a game with; the template has one example of every kind of question.</p>
      ) : (
        <ul className="divide-y divide-hec-line border-y border-hec-line" aria-label="Your question sets">
          {p.sets.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3" data-arcade-set={s.id}>
              <FileSpreadsheet className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                {renaming?.id === s.id ? (
                  <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); const r = renaming; void act(async () => { await p.onRename(r.id, r.title); setRenaming(null); }, "Renamed."); }}>
                    <input className={cn(FIELD, "max-w-md")} maxLength={120} value={renaming.title} onChange={(e) => setRenaming({ id: s.id, title: e.target.value })} aria-label="New name" autoFocus />
                    <button type="submit" className={BUTTON_SECONDARY} disabled={busy || !renaming.title.trim()}>Save the name</button>
                    <button type="button" className={BUTTON_QUIET} onClick={() => setRenaming(null)}>Cancel</button>
                  </form>
                ) : (
                  <>
                    <p className="truncate text-hec-body font-medium text-hec-ink">{s.title}</p>
                    <p className="text-hec-small text-hec-ink-soft">
                      {s.questions.length} questions: {kinds(s.questions)}
                      {parseCustomConfig(s.custom) ? " · Custom game template" : ""}
                    </p>
                    {withoutExplanation(s.questions) > 0 && (
                      <p className="text-hec-small text-hec-ink" data-arcade-no-explain>
                        {withoutExplanation(s.questions) === 1 ? "1 question has" : `${withoutExplanation(s.questions)} questions have`} no explanation, so the children see only the answer.
                        Download the set, fill the Explanation column, and upload it as a new version.
                      </p>
                    )}
                  </>
                )}
              </div>
              {renaming?.id !== s.id && (removing === s.id ? (
                <div className="flex flex-wrap items-center gap-2 text-hec-small text-hec-ink">
                  Take “{s.title}” off your list?
                  <button type="button" className={BUTTON_SECONDARY} disabled={busy} onClick={() => void act(async () => { await p.onRemove(s.id); setRemoving(null); }, "Taken off your list.")}>Yes, remove it</button>
                  <button type="button" className={BUTTON_QUIET} onClick={() => setRemoving(null)}>Keep it</button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={BUTTON_QUIET} onClick={() => setRenaming({ id: s.id, title: s.title })}>Rename</button>
                  <button type="button" className={BUTTON_QUIET} disabled={busy} onClick={() => { replacing.current = s; file.current?.click(); }}>Upload a new version</button>
                  <button type="button" className={BUTTON_QUIET} onClick={() => download(`${s.title.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "questions"}.csv`, csvOf(s.questions))}>Download</button>
                  <button type="button" className={BUTTON_QUIET} onClick={() => setRemoving(s.id)}>Remove</button>
                </div>
              ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
