import { useState } from "react";
import { Plus } from "lucide-react";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { SetEditor } from "@/components/language-support/SetEditor";
import { useActivations, useMySets, useTeacherClasses } from "@/hooks/useLanguageSupport";
import { ATTRIBUTION } from "@/lib/languageSupport/strip";
import { cn } from "@/lib/utils";
import {
  EmptyState,
  ErrorState,
  Page,
  PageHeader,
  SkeletonRows,
  StatusBadge,
  FOCUS,
  NAME,
} from "@/components/aurelia";

/**
 * Language Support: picture sets for beginner readers. A teacher builds a set,
 * checks the pictures, and switches it on for the classes they choose.
 */
export default function TeacherLanguageSupport() {
  const { data: sets = [], isLoading, error, refetch, isFetching } = useMySets();
  // A failed read throws now (R3 N1): the badge still counts the classes a set is on for (that read is
  // its own), but says the names could not be loaded instead of showing a count with no names.
  const { data: classes = [], isError: classesFailed } = useTeacherClasses();
  const { data: activations = {}, isError: activationsFailed } = useActivations(sets.map((s) => s.id));
  // "new" is the blank editor; otherwise the id of the set being edited.
  const [selected, setSelected] = useState<string | "new" | null>(null);

  const current = selected && selected !== "new" ? sets.find((s) => s.id === selected) ?? null : null;
  const showEditor = selected === "new" || !!current;
  const className = (id: string) => classes.find((c) => c.id === id)?.name ?? "";

  let listBody;
  if (isLoading) {
    listBody = <SkeletonRows rows={4} figure={false} label="Loading your sets" />;
  } else if (error) {
    listBody = (
      <ErrorState
        title="Your sets could not be loaded"
        body="Language support may not be switched on yet. Ask the school's admin to apply the latest database update, or try again. Nothing was changed."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  } else if (sets.length === 0) {
    listBody = (
      <EmptyState
        kind="none"
        compact
        title="You have no sets yet"
        body="A set is a short list of sentences with pictures for beginner readers."
        action={<Button className="min-h-hec-target" onClick={() => setSelected("new")}><Plus className="h-4 w-4" aria-hidden={true} /> New set</Button>}
      />
    );
  } else {
    listBody = (
      <ul className="space-y-2">
        {sets.map((s) => {
          const onIds = Object.entries(activations[s.id] ?? {}).filter(([, a]) => a).map(([id]) => id);
          const on = classesFailed ? onIds : onIds.map((id) => className(id)).filter(Boolean);
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => setSelected(s.id)}
                aria-current={selected === s.id ? "true" : undefined}
                className={cn(
                  "w-full min-h-hec-target rounded-hec-lg border border-hec-line bg-hec-surface p-3 text-left transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
                  FOCUS,
                  selected === s.id && "border-hec-brass bg-hec-sunken",
                )}
              >
                <span className={cn(NAME, "block text-hec-body font-medium text-hec-ink")}>{s.title}</span>
                <span className="block text-hec-caption text-hec-ink-soft tabular-nums">{s.sentences.length} sentence{s.sentences.length === 1 ? "" : "s"}</span>
                <span className="mt-2 block space-y-1">
                  {activationsFailed ? (
                    <StatusBadge tone="neutral">Classes could not be checked</StatusBadge>
                  ) : on.length ? (
                    <>
                      <StatusBadge tone="success">On for {on.length} class{on.length === 1 ? "" : "es"}</StatusBadge>
                      <span className={cn(NAME, "block text-hec-small text-hec-ink-soft")}>
                        {classesFailed ? "The class names could not be loaded." : on.join(", ")}
                      </span>
                    </>
                  ) : (
                    <StatusBadge tone="neutral">Not switched on for any class</StatusBadge>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <Layout title="Language support">
      <Page variant="workspace">
        <PageHeader
          eyebrow="Teaching materials"
          title="Language support"
          description="Turn sentences into pictures for Grade 1 to 3 readers, then choose which of your classes can read them."
          actions={
            <Button className="min-h-hec-target w-full sm:w-auto" onClick={() => setSelected("new")}>
              <Plus className="h-4 w-4" aria-hidden={true} /> New set
            </Button>
          }
        />

        <div className="grid gap-8 md:grid-cols-[18rem_minmax(0,1fr)]">
          <aside aria-label="Your sets" className={cn("space-y-3", showEditor && "hidden md:block")}>
            {listBody}
          </aside>

          <div className={cn("min-w-0", !showEditor && "hidden md:block")}>
            {showEditor ? (
              <div className="space-y-3">
                <Button variant="ghost" size="sm" className="min-h-hec-target md:hidden" onClick={() => setSelected(null)}>Back to all sets</Button>
                <SetEditor
                  key={selected}
                  set={current}
                  onSaved={(id) => setSelected(id)}
                  onDeleted={() => setSelected(null)}
                />
              </div>
            ) : (
              <div className="space-y-4">
                {/* Aligned with the top of the set list on the left (R2 craft), not floating mid-column. */}
                <EmptyState
                  kind="none"
                  compact
                  className="mx-0 max-w-prose items-start py-0 text-left"
                  title="Choose a set, or make a new one"
                  body="Pick a set on the left to edit it and to see which classes can read it."
                />
                <p className="text-hec-caption text-hec-ink-soft">{ATTRIBUTION}</p>
              </div>
            )}
          </div>
        </div>
      </Page>
    </Layout>
  );
}
