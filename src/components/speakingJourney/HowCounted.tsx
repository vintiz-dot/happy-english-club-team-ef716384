import { HOW_COUNTED } from "@/lib/speakingJourney";

/** "How this is counted", folded, under every speaking journey view. */
export function HowCounted({ title = "How this is counted" }: { title?: string }) {
  return (
    <details className="mt-8 rounded-hec-md border border-hec-line bg-hec-raised p-4 text-hec-small text-hec-ink">
      <summary className="cursor-pointer font-medium">{title}</summary>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-hec-ink-soft">
        {HOW_COUNTED.map((line) => <li key={line}>{line}</li>)}
      </ul>
    </details>
  );
}
