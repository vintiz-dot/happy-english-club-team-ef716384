/**
 * The assistant on the family home, as a BUTTON (Aurelia FAM-HOME, rule 4 of the lead's direction).
 *
 * It used to be an always-open panel beside the teacher-approved facts, marked only by a sparkle. Now it is a quiet
 * button under the portrait; pressing it opens the same `AssistantChat` in place (fx `Disclosure`), under a line
 * that says in words that what follows is written by the assistant (AI), not by a teacher. The chat is mounted on
 * first open and kept for the visit, so a conversation survives closing and reopening. The chat component itself
 * belongs to another package and is used unchanged.
 */
import { useId, useState } from "react";
import { MessageCircleQuestion, Sparkles } from "lucide-react";
import { AssistantChat } from "@/components/chat/AssistantChat";
import { Disclosure } from "@/components/fx/Disclosure";
import { Surface } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { FamilyBi } from "@/components/family/FamilyBi";
import { familyCopy } from "@/lib/copy/family";
import { cn } from "@/lib/utils";

const SECONDARY_BUTTON =
  "inline-flex min-h-hec-target w-full items-center justify-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-6 text-hec-body font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken sm:w-auto";

export function FamilyAssistant({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const panel = useId();

  return (
    <section aria-labelledby={`${panel}-title`} className={cn("min-w-0 space-y-4", className)}>
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h2 id={`${panel}-title`} className="flex items-start gap-2 font-display text-hec-h2 font-medium text-hec-ink">
            <Sparkles className="mt-1 h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
            <FamilyBi k="assistant.title" viClassName="font-sans text-hec-caption" />
          </h2>
          <p className="flex items-start gap-2 text-hec-small text-hec-ink-soft">
            <MessageCircleQuestion className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span className="min-w-0">
              {familyCopy["assistant.note"].en}
              <span lang="vi" className="block text-hec-caption">{familyCopy["assistant.note"].vi}</span>
            </span>
          </p>
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panel}
          onClick={() => {
            setMounted(true);
            setOpen((v) => !v);
          }}
          className={cn(SECONDARY_BUTTON, FOCUS, "shrink-0")}
        >
          {/* Round 2: the Vietnamese on the button too (R1 Major 7) */}
          <FamilyBi k={open ? "assistant.close" : "assistant.open"} inline />
        </button>
      </div>

      <Disclosure id={panel} open={open}>
        <Surface tone="sunken" padding="sm" className="space-y-3">
          {/* The AI label, in words, above everything the assistant writes */}
          <p className="inline-flex items-center gap-2 rounded-full border border-hec-line bg-hec-surface px-3 py-1 text-hec-caption font-medium text-hec-ink-soft">
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              {familyCopy["assistant.label"].en}
              <span lang="vi" className="text-hec-ink-faint"> · {familyCopy["assistant.label"].vi}</span>
            </span>
          </p>
          <div className="h-[min(72vh,600px)] min-h-0">
            {mounted ? <AssistantChat className="h-full" /> : null}
          </div>
        </Surface>
      </Disclosure>
    </section>
  );
}
