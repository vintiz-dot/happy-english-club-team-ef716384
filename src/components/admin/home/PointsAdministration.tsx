/**
 * Admin home > Points > Points administration: the two tools that change
 * saved standings or delete point history, closed until asked for. Neither
 * tool is mounted (nor reads its class and child lists) until the part is
 * first opened (HomeDisclosure). Each tool keeps its own confirm.
 */
import { LeaderboardResetControl } from "@/components/admin/LeaderboardResetControl";
import { PointsResetControl } from "@/components/admin/PointsResetControl";
import { HomeDisclosure } from "./HomeDisclosure";

export function PointsAdministration() {
  return (
    <HomeDisclosure
      title="Points administration"
      summary="Save a month's final standings, or reset points for corrections. A reset cannot be undone."
    >
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
        <LeaderboardResetControl />
        <div className="border-t border-hec-line pt-8 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0">
          <PointsResetControl />
        </div>
      </div>
    </HomeDisclosure>
  );
}
