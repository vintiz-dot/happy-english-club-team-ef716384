import type { ElementType, ReactNode } from "react";
import { PageHeader } from "@/components/aurelia";

/**
 * The heading block shared by the wall pages: since Project Aurelia (STU-LOOKING) the same PageHeader every student
 * page wears (serif title, one line under it). `icon` is kept in the props so a caller that still passes one (Record my
 * video) compiles; the icon tile is gone, a title carries the page.
 */
export function WallHeader({ title, sub }: { icon?: ElementType; title: ReactNode; sub: ReactNode }) {
  return <PageHeader title={title} description={sub} />;
}

/** One calm sentence, on paper, for an empty or failed wall. */
export function WallNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-hec-lg border border-dashed border-hec-line-strong bg-hec-surface p-8 text-center">
      <p className="mx-auto max-w-sm break-words text-hec-body text-hec-ink-soft">{children}</p>
    </div>
  );
}
