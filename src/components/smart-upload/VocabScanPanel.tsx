import type { ComponentProps } from "react";
import { ChildTiles } from "./ChildTiles";

type TilesProps = Omit<ComponentProps<typeof ChildTiles>, "mode">;

/** The Vocab Scan tab: a tile per child, each the camera for that child's vocabulary page (presentational). */
export function VocabScanPanel({ tiles }: { tiles: TilesProps }) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-hec-small font-medium text-hec-ink">Tap a child to photograph their vocabulary page</p>
        <p className="text-hec-small text-hec-ink-soft">
          The assistant reads each word, its meaning and its example sentence, checks the grammar and suggests pictures. The words wait for you in the review list; none reaches the child's word bank until you approve them.
        </p>
      </div>
      <ChildTiles {...tiles} mode="vocab" />
      <p className="text-hec-small text-hec-ink-soft">
        What happens to a photo: it is made smaller on this device, uploaded, read by the assistant, then its words wait in the review list below. Points are awarded when you approve them, not before.
      </p>
    </div>
  );
}
