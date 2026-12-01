/**
 * What a family page says when nobody on the account studies now and children who have LEFT are on record (Aurelia
 * C6 FAM, R9 Major 1 and Minor 1). Presentational: the page decides which state applies with the one rule both pages
 * share (childSelection.emptyRosterState) and hands in what the left read returned; nothing is read or worked out here,
 * and no amount is shown (a bill's figures are calculate-tuition's, on Tuition).
 *  - AllLeftNoBills (Tuition and the home): they have left, and none has a bill holding money in the twelve months
 *    read: said plainly, never "No children are linked", and an older bill is the school office's.
 *  - AllLeftHome (the home): they have left and their bills are on Tuition: one link there (one child: that child's
 *    own bill, `/tuition?student=<id>`; several: the list on Tuition).
 */
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { FamilyBi } from "@/components/family/FamilyBi";
import { leftBillsPath, type LeftChild } from "@/components/family/childSelection";

/** The one child's full name when exactly one child is meant and the record holds a name; otherwise null. */
function soleName(rows: ReadonlyArray<{ full_name?: string | null }>): string | null {
  if (rows.length !== 1) return null;
  const name = typeof rows[0].full_name === "string" ? rows[0].full_name.trim() : "";
  return name || null;
}

function LeftTitle({ name }: { name: string | null }) {
  return name ? (
    <FamilyBi k="left.oneLeftTitle" vars={{ name }} className="break-words" viClassName="font-sans text-hec-small" />
  ) : (
    <FamilyBi k="left.allLeftTitle" viClassName="font-sans text-hec-small" />
  );
}

/** `students`: every child who has left that the read returned (with a bill or not). */
export function AllLeftNoBills({ students }: { students: ReadonlyArray<{ full_name?: string | null }> }) {
  return (
    <EmptyState
      as="h2"
      kind="none"
      title={<LeftTitle name={soleName(students)} />}
      body={<FamilyBi k="left.noBillsBody" viClassName="text-hec-caption" />}
    />
  );
}

/** `kids`: the children who have left with a bill holding money (childSelection.leftChildrenWithBills), at least one. */
export function AllLeftHome({ kids }: { kids: ReadonlyArray<Pick<LeftChild, "id" | "full_name">> }) {
  const name = soleName(kids);
  return (
    <EmptyState
      as="h2"
      kind="none"
      title={<LeftTitle name={name} />}
      body={<FamilyBi k={name ? "home.oneLeftBody" : "home.allLeftBody"} viClassName="text-hec-caption" />}
      action={
        // A link that looks like the page's one action: the bills are another page (Tuition), not something done here.
        // Long names wrap inside it, never cut.
        <Button asChild className="h-auto min-h-hec-target whitespace-normal py-2 text-left">
          <Link to={leftBillsPath(kids.map((k) => k.id))}>
            {/* the Vietnamese in the button's own ink (the page's faint ink is not readable on the action colour) */}
            {name ? <FamilyBi k="home.seeBillsOne" vars={{ name }} inline className="break-words" viClassName="text-current" /> : <FamilyBi k="home.seeBills" inline viClassName="text-current" />}
            <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
          </Link>
        </Button>
      }
    />
  );
}
