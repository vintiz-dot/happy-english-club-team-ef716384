/**
 * One picture set: type sentences, check the pictures, save, and choose which
 * of your classes may read it. Nothing reaches a child until it is saved AND
 * switched on for their class.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, FileUp, Loader2, Save, Trash2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { EmptyState, Section, StatusBadge } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { useAuth } from "@/hooks/useAuth";
import {
  lsDb, useActivations, useOverrides, useTeacherClasses, type LanguageSet,
} from "@/hooks/useLanguageSupport";
import { lookupPictogram } from "@/lib/languageSupport/arasaac";
import {
  ATTRIBUTION, approvedSentence, buildStrip, flagsIn, readImportedSet, withPictogram, withoutPicture,
  type ApprovedSentence, type Cell, type Lexicon,
} from "@/lib/languageSupport/strip";
import { PictureStrip } from "./PictureStrip";
import { PictogramPicker } from "./PictogramPicker";

/** The bundled picture lexicon is loaded on first use, not with the app. */
let lexiconPromise: Promise<Lexicon> | null = null;
export const loadLexicon = () =>
  (lexiconPromise ??= import("@/lib/languageSupport/lexicon.json").then((m) => (m.default as any).concepts as Lexicon));

interface Props {
  set: LanguageSet | null; // null = a new set
  onSaved: (id: string) => void;
  onDeleted: () => void;
}

export function SetEditor({ set, onSaved, onDeleted }: Props) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [title, setTitle] = useState(set?.title ?? "");
  const [description, setDescription] = useState(set?.description ?? "");
  const [sentences, setSentences] = useState<ApprovedSentence[]>(set?.sentences ?? []);
  const [draft, setDraft] = useState("");
  const [building, setBuilding] = useState(false);
  const [lexicon, setLexicon] = useState<Lexicon>({});
  const [picking, setPicking] = useState<{ s: number; c: number } | null>(null);
  const [dirty, setDirty] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: overrides = {} } = useOverrides();
  const {
    data: classes = [],
    isError: classesFailed,
    refetch: refetchClasses,
    isFetching: classesFetching,
    isLoading: classesLoading,
  } = useTeacherClasses();
  const {
    data: activations = {},
    isError: activationsFailed,
    isLoading: activationsLoading,
    refetch: refetchActivations,
    isFetching: activationsFetching,
  } = useActivations(set ? [set.id] : []);
  const live = set ? activations[set.id] ?? {} : {};

  useEffect(() => { void loadLexicon().then(setLexicon); }, []);
  // Switching to another set (or to a new one) starts from that set.
  useEffect(() => {
    setTitle(set?.title ?? "");
    setDescription(set?.description ?? "");
    setSentences(set?.sentences ?? []);
    setDirty(false);
    setDraft("");
  }, [set?.id]);

  const touch = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setDirty(true); };

  const addSentences = async () => {
    // One sentence per line, so a whole page of text can be pasted in at once.
    const lines = draft.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return;
    setBuilding(true);
    try {
      const lex = Object.keys(lexicon).length ? lexicon : await loadLexicon();
      const built: ApprovedSentence[] = [];
      for (const line of lines.slice(0, 30)) {
        built.push(approvedSentence(await buildStrip(line, { lexicon: lex, overrides, lookup: lookupPictogram })));
      }
      setSentences((s) => [...s, ...built]);
      setDraft("");
      setDirty(true);
    } finally {
      setBuilding(false);
    }
  };

  const picked = useMutation({
    mutationFn: async ({ concept, pictogram }: { concept: string; pictogram: number }) => {
      const { error } = await lsDb
        .from("language_support_overrides")
        .upsert({ owner_user_id: user!.id, concept, pictogram }, { onConflict: "owner_user_id,concept" });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["language-support-overrides"] }),
    onError: () => toast.error("The picture was changed here, but could not be remembered for next time."),
  });

  const choose = (pictogram: number) => {
    if (!picking) return;
    const cell = sentences[picking.s]?.cells[picking.c];
    if (!cell) return;
    const concept = (cell.concept ?? cell.text).toLowerCase();
    // The same word in every sentence of this set gets the same picture.
    setSentences((all) =>
      all.map((sentence, si) => ({
        ...sentence,
        cells: sentence.cells.map((c, ci) =>
          (si === picking.s && ci === picking.c) || (c.kind !== "word" && c.concept === concept)
            ? withPictogram(c, pictogram)
            : c,
        ),
      })),
    );
    setDirty(true);
    setPicking(null);
    picked.mutate({ concept, pictogram });
  };

  const remove = () => {
    if (!picking) return;
    setSentences((all) =>
      all.map((sentence, si) =>
        si !== picking.s
          ? sentence
          : { ...sentence, cells: sentence.cells.map((c, ci) => (ci === picking.c ? withoutPicture(c, sentence.tokens) : c)) },
      ),
    );
    setDirty(true);
    setPicking(null);
  };

  const save = useMutation({
    mutationFn: async () => {
      const row = { title: title.trim(), description: description.trim() || null, sentences };
      if (!row.title) throw new Error("Give the set a name first.");
      if (set) {
        const { error } = await lsDb.from("language_support_sets").update(row).eq("id", set.id);
        if (error) throw error;
        return set.id as string;
      }
      const { data, error } = await lsDb
        .from("language_support_sets")
        .insert({ ...row, owner_user_id: user!.id })
        .select("id")
        .single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: (id) => {
      toast.success("Set saved");
      setDirty(false);
      qc.invalidateQueries({ queryKey: ["language-support-sets"] });
      qc.invalidateQueries({ queryKey: ["language-support-for-student"] });
      onSaved(id);
    },
    onError: (e: any) => toast.error(e?.message || "The set could not be saved."),
  });

  const activate = useMutation({
    mutationFn: async ({ classId, on }: { classId: string; on: boolean }) => {
      const { error } = await lsDb
        .from("language_support_set_classes")
        .upsert({ set_id: set!.id, class_id: classId, active: on, created_by: user!.id }, { onConflict: "set_id,class_id" });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["language-support-activations"] });
      qc.invalidateQueries({ queryKey: ["language-support-for-student"] });
    },
    onError: () => toast.error("That class could not be changed."),
  });

  const del = useMutation({
    mutationFn: async () => {
      const { error } = await lsDb.from("language_support_sets").delete().eq("id", set!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Set deleted");
      qc.invalidateQueries({ queryKey: ["language-support-sets"] });
      qc.invalidateQueries({ queryKey: ["language-support-for-student"] });
      onDeleted();
    },
    onError: () => toast.error("The set could not be deleted."),
  });

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const imported = readImportedSet(JSON.parse(await file.text()));
      if (!imported.sentences.length) return toast.error("No sentences with pictures were found in that file.");
      setSentences((s) => [...s, ...imported.sentences]);
      if (!title.trim()) setTitle(imported.title);
      setDirty(true);
      toast.success(
        `Added ${imported.sentences.length} sentence${imported.sentences.length === 1 ? "" : "s"}` +
          (imported.skipped ? ` (${imported.skipped} skipped)` : ""),
      );
    } catch {
      toast.error("That file is not a picture set.");
    }
  };

  const toCheck = useMemo(() => sentences.reduce((n, s) => n + flagsIn(s).length, 0), [sentences]);
  const pickedCell: Cell | null = picking ? sentences[picking.s]?.cells[picking.c] ?? null : null;
  const activeCount = classes.filter((c) => live[c.id]).length;

  // What the page can honestly say about saving this set.
  const saveLine = save.isPending
    ? "Saving..."
    : save.isError
      ? `Not saved: ${(save.error as any)?.message || "the set could not be saved"}. Your changes are still here; press Save to try again.`
      : dirty
        ? "Unsaved changes. Children see nothing new until you save."
        : set
          ? "Saved. Children see this set exactly as saved."
          : "Not saved yet.";
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h2 className="font-display text-hec-h1 font-medium text-hec-ink">{set ? "Edit set" : "New set"}</h2>
        <p className="text-hec-small text-hec-ink-soft">
          A set is a short list of sentences with pictures. Children read it one sentence at a time. Nothing reaches a child until it is saved and switched on for their class.
        </p>
        <p role="status" aria-live="polite" className={save.isError ? "text-hec-small text-hec-danger" : "text-hec-small text-hec-ink"}>{saveLine}</p>
      </div>

      <Section as="h3" size="md" divided={false} title="1. Name the set">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="ls-title" className="text-hec-small font-medium leading-normal text-hec-ink">Name (required)</Label>
            <Input id="ls-title" value={title} maxLength={120} placeholder="Week 3: farm animals" onChange={(e) => touch(setTitle)(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ls-desc" className="text-hec-small font-medium leading-normal text-hec-ink">Note for children (optional)</Label>
            <Input id="ls-desc" value={description} onChange={(e) => touch(setDescription)(e.target.value)} placeholder="Read and look at the pictures" />
          </div>
        </div>
      </Section>

      <Section
        as="h3"
        size="md"
        title="2. Write the sentences and check the pictures"
        description="Pictures sit over the words they came from. Press a picture to change it. Pictures marked to check are the ones the finder was less sure about: it guesses, you decide what a child sees."
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="ls-draft" className="text-hec-small font-medium leading-normal text-hec-ink">Sentences, one per line</Label>
            <Textarea
              id="ls-draft"
              value={draft}
              rows={3}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={"The cat sits on the mat.\nTwo birds fly in the sky."}
            />
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button className="min-h-hec-target" onClick={addSentences} disabled={building || !draft.trim()}>
                {building ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} /> : <Wand2 className="h-4 w-4" aria-hidden={true} />}
                {building ? "Finding pictures..." : "Add with pictures"}
              </Button>
              <Button variant="outline" className="min-h-hec-target" onClick={() => fileRef.current?.click()}>
                <FileUp className="h-4 w-4" aria-hidden={true} /> Import a set file
              </Button>
              <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" tabIndex={-1} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
            </div>
          </div>

          {sentences.length === 0 ? (
            <EmptyState kind="none" compact title="No sentences yet" body="Type one above, one per line, then press Add with pictures." />
          ) : (
            <ol className="space-y-3">
              {sentences.map((sentence, si) => {
                const flags = flagsIn(sentence);
                return (
                  <li key={`${si}-${sentence.text}`} className="rounded-hec-md border border-hec-line p-3">
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <span className="text-hec-caption text-hec-ink-soft tabular-nums">Sentence {si + 1}</span>
                      <div className="flex items-center gap-2">
                        {flags.length > 0 && (
                          <StatusBadge tone="warn" icon={AlertTriangle} title={flags.join("\n")}>
                            {flags.length} to check
                          </StatusBadge>
                        )}
                        <Button variant="ghost" size="icon" className="min-h-hec-target min-w-hec-target text-hec-ink-soft" aria-label={`Remove sentence ${si + 1}`}
                          onClick={() => { setSentences((a) => a.filter((_, i) => i !== si)); setDirty(true); }}>
                          <Trash2 className="h-5 w-5" aria-hidden={true} />
                        </Button>
                      </div>
                    </div>
                    <PictureStrip cells={sentence.cells} onCellClick={(_, ci) => setPicking({ s: si, c: ci })} />
                  </li>
                );
              })}
            </ol>
          )}
          {toCheck > 0 && (
            <p className="text-hec-small text-hec-ink">
              {toCheck} picture{toCheck === 1 ? "" : "s"} to double-check before you save.
            </p>
          )}
        </div>
      </Section>

      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" className="min-h-hec-target w-full sm:w-auto" onClick={() => save.mutate()} disabled={save.isPending || (!dirty && !!set)}>
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} /> : <Save className="h-4 w-4" aria-hidden={true} />}
          {save.isPending ? "Saving..." : set ? "Save changes" : "Save the set"}
        </Button>
        {set && !dirty && !save.isPending && <span className="flex items-center gap-1 text-hec-small text-hec-ink-soft"><CheckCircle2 className="h-4 w-4 text-hec-leaf" aria-hidden={true} /> Saved</span>}
        {set && (
          <Button variant="destructive-quiet" className="min-h-hec-target sm:ml-auto" disabled={del.isPending}
            onClick={() => setConfirmDelete(true)}>
            <Trash2 className="h-4 w-4" aria-hidden={true} /> Delete the set
          </Button>
        )}
      </div>

      <Section
        as="h3"
        size="md"
        title="3. Who will see it?"
        description={
          set
            ? "Children in a class you switch on find this set under Picture Reader and can read it. Switch the class off and they no longer see it. Only your own classes are listed."
            : "Save the set first, then choose which classes can read it."
        }
      >
        {!set ? null : classesFailed || activationsFailed ? (
          // useTeacherClasses (useLanguageSupport.ts) and useActivations throw on a failed read (R3 N1):
          // never "no classes" then, and never a switch that says Off when the read could not tell.
          <div role="alert" className="flex max-w-prose flex-col items-start gap-2 text-hec-small text-hec-ink">
            <span>
              {classesFailed
                ? "Your classes could not be loaded, so they cannot be switched here. Nothing was changed."
                : "Which classes this set is on for could not be loaded, so the switches are not shown. Nothing was changed."}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-hec-target"
              onClick={() => {
                if (classesFailed) void refetchClasses();
                if (activationsFailed) void refetchActivations();
              }}
              disabled={classesFetching || activationsFetching}
            >
              {classesFetching || activationsFetching ? "Trying again..." : "Try again"}
            </Button>
          </div>
        ) : classesLoading || activationsLoading ? (
          <p className="text-hec-small text-hec-ink-soft" role="status">Loading your classes...</p>
        ) : classes.length === 0 ? (
          <p className="text-hec-small text-hec-ink-soft">You have no classes yet.</p>
        ) : (
          <>
            <ul className="divide-y divide-hec-line">
              {classes.map((c) => (
                <li key={c.id} className="flex min-h-hec-target items-center justify-between gap-3 py-2">
                  <Label htmlFor={`ls-class-${c.id}`} className="min-w-0 flex-1 cursor-pointer break-words text-hec-body font-medium leading-normal text-hec-ink">{c.name}</Label>
                  <span className="shrink-0 text-hec-small text-hec-ink-soft">{live[c.id] ? "On: children can read it" : "Off: children cannot see it"}</span>
                  <Switch
                    id={`ls-class-${c.id}`}
                    checked={!!live[c.id]}
                    disabled={activate.isPending || dirty}
                    onCheckedChange={(on) => activate.mutate({ classId: c.id, on })}
                  />
                </li>
              ))}
            </ul>
            <p className="mt-2 text-hec-small text-hec-ink-soft tabular-nums">
              {dirty ? "Save your changes before switching classes. " : ""}
              On for {activeCount} of {classes.length} class{classes.length === 1 ? "" : "es"}.
            </p>
          </>
        )}
      </Section>

      <p className="text-hec-caption text-hec-ink-soft">{ATTRIBUTION}</p>

      <PictogramPicker cell={pickedCell} lexicon={lexicon} onClose={() => setPicking(null)} onPick={choose} onRemove={remove} />

      <ConfirmDestructiveDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete "${set?.title ?? ""}"?`}
        description="Children will no longer see this set in any class. This cannot be undone."
        keepLabel="Keep the set"
        actionLabel="Delete the set"
        busyLabel="Deleting..."
        onConfirm={() => del.mutateAsync()}
      />
    </div>
  );
}
