/**
 * Admin home > Points: the last section of the home, two closed parts under
 * one heading, each opening in place.
 *
 *   Points and leaderboards   the centre's board, the points audit, the terms (PointsCentre, unchanged)
 *   Points administration     save standings, reset points
 *
 * The board is a tool, not a decision, so it no longer sits in the middle of
 * the home; it stays one click away here. Nothing inside either part mounts
 * or reads until it is opened.
 */
import { Section } from "@/components/aurelia";
import { PointsCentre } from "@/components/admin/PointsCentre";
import { HomeDisclosure } from "./HomeDisclosure";
import { PointsAdministration } from "./PointsAdministration";

export function PointsSection() {
  return (
    <Section title="Points">
      <div className="min-w-0 divide-y divide-hec-line border-y border-hec-line">
        <HomeDisclosure
          title="Points and leaderboards"
          summary="The whole centre's board, every manual point change, and the term dates."
        >
          <PointsCentre />
        </HomeDisclosure>
        <PointsAdministration />
      </div>
    </Section>
  );
}
