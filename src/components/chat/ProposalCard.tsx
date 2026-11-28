/**
 * The card an admin confirms before the assistant's plan is carried out.
 *
 * Every line on it was written by the database (ai_action_preview), not by
 * the model, so what it says is what Confirm will do.
 */
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { AlertTriangle, ClipboardCheck } from "lucide-react";
import { motion } from "framer-motion";
import { LiveDot } from "@/components/fx/LiveDot";
import { dur, ease, useMotionLevel } from "@/components/fx/motion";
import type { AiProposal } from "@/lib/aiActions";

interface ProposalCardProps {
  proposal: AiProposal;
  busy: boolean;
  onConfirm: () => void;
  onChange: () => void;
  onCancel: () => void;
}

export function ProposalCard({ proposal, busy, onConfirm, onChange, onCancel }: ProposalCardProps) {
  const level = useMotionLevel();
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelRef.current?.focus();
  }, []);
  // Paper arriving, once: fade and an 8 px rise (calm: fade only; off: none).
  const arrive =
    level === "off"
      ? { initial: false as const }
      : {
          initial: { opacity: 0, y: level === "calm" ? 0 : 8 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: dur.reveal, ease },
        };
  return (
    <motion.div
      {...arrive}
      role="group"
      aria-label="Proposed change, waiting for your confirmation"
      className="space-y-2 rounded-hec-lg border border-hec-line bg-hec-surface p-4 text-hec-ink shadow-hec-1"
    >
      <p className="flex items-center gap-2 text-hec-caption font-medium text-hec-ink">
        <ClipboardCheck className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
        You asked me to:
      </p>
      <ul className="list-disc space-y-1 pl-5 text-hec-small text-hec-ink">
        {proposal.summary.map((line) => (
          <li key={line} className="break-words">{line}</li>
        ))}
      </ul>
      {proposal.warnings.length > 0 && (
        <div className="space-y-1 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint px-3 py-2">
          {proposal.warnings.map((w) => (
            <p key={w} className="flex gap-2 text-hec-caption text-hec-ink">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden />
              {w}
            </p>
          ))}
        </div>
      )}
      <p className="text-hec-caption text-hec-ink-soft">
        Nothing has changed yet. Confirm saves all of it together, and you can undo it in one click.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={onConfirm} disabled={busy}>
          {busy && <LiveDot />}
          {busy ? "Applying" : "Confirm"}
        </Button>
        <Button size="sm" variant="outline" onClick={onChange} disabled={busy}>
          Change
        </Button>
        {/* The safe action takes focus when the card appears, so Enter cannot save by accident. */}
        <Button ref={cancelRef} size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </motion.div>
  );
}
