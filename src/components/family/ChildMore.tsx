/**
 * "More about {name}" - the in-place expansion at the end of a child's portrait (docs/EXPERIENCE_DESIGN_BRIEF.md H3;
 * Aurelia FAM-HOME). There is no parent-facing page for one child, so no route is added: it opens where the parent
 * tapped (fx `Disclosure`) and shows the earlier approved lesson notes the page already holds as a `Timeline`, in
 * full: nothing is cut off.
 *
 * The approved level now sits in the portrait's header with its date, so it is not repeated here.
 *
 * Not here, because the page reads no such data and no query is added: the teacher's notes with name and date
 * (teacher_notes), approved work and shared videos, and the class figures of get_class_skill_summary. Approved
 * content only; no other child is named.
 */
import { useId, useState } from "react";
import { ChevronDown, NotebookPen } from "lucide-react";
import { Disclosure } from "@/components/fx/Disclosure";
import { Timeline, TimelineItem } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { FamilyBi } from "@/components/family/FamilyBi";
import { familyCopy } from "@/lib/copy/family";
import { cn } from "@/lib/utils";

export interface EarlierLesson {
  key: string;
  title: React.ReactNode;
  /** formatted for reading: "Fri 20 Nov", with the Vietnamese line's own "T6 20/11" after it */
  day: React.ReactNode;
  /** the calendar date, for <time> */
  dateTime?: string;
  summary: string | null;
  homework: string | null;
}

export function ChildMore({ name, earlier }: { name: string; earlier: EarlierLesson[] }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  if (earlier.length === 0) return null;
  return (
    // Round 4: the last part of the portrait's main column, on the same hairline rhythm as the parts above it
    <div className="min-w-0 border-t border-hec-line pt-6">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex min-h-hec-target w-full items-center justify-between gap-3 rounded-hec-md px-1 py-2 text-left text-hec-body font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
          FOCUS,
        )}
      >
        <span className="min-w-0 whitespace-normal break-words">
          {/* Round 2: "Earlier lesson notes" (it opens the class's earlier notes, not more about the child) */}
          {open ? <FamilyBi k="child.less" viClassName="text-hec-caption" /> : <FamilyBi k="child.more" viClassName="text-hec-caption" />}
        </span>
        <ChevronDown
          className={cn("h-5 w-5 shrink-0 text-hec-ink-faint transition-transform duration-hec-tab ease-hec motion-reduce:transition-none", open && "rotate-180")}
          aria-hidden
        />
      </button>
      <Disclosure id={panel} open={open} contentClassName="pt-4">
        <h3 className="mb-4 font-display text-hec-h3 font-medium text-hec-ink">
          <FamilyBi k="more.earlier" viClassName="font-sans text-hec-caption" />
        </h3>
        <Timeline>
          {earlier.map((l) => (
            <TimelineItem
              key={l.key}
              as="h4"
              date={l.day}
              dateTime={l.dateTime}
              title={l.title}
              body={
                l.summary || l.homework ? (
                  <div className="space-y-2">
                    {l.summary ? <p className="whitespace-pre-line text-hec-small text-hec-ink-soft">{l.summary}</p> : null}
                    {l.homework ? (
                      <p className="flex items-start gap-2 text-hec-small text-hec-ink">
                        <NotebookPen className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
                        <span className="min-w-0 whitespace-pre-line">
                          <span className="font-semibold">
                            <span lang="vi">{familyCopy["lesson.practice"].vi}</span>
                            <span className="font-normal text-hec-ink-soft"> · {familyCopy["lesson.practice"].en}</span>:
                          </span>{" "}
                          {l.homework}
                        </span>
                      </p>
                    ) : null}
                  </div>
                ) : undefined
              }
            />
          ))}
        </Timeline>
      </Disclosure>
    </div>
  );
}
