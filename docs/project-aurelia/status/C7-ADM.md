Where I am / next step: working. P6 (Ended row at 390) and the slot line's en dash done; next H8b, S11-S14, the sticky tops, H9, the capturable states.

# C7 ADM: the administrator portal, corrective round 7

Brief: `aurelia-cont-reviews/R10-ADMIN.md`. Presentation and flow only: no rpc, write, calculation, permission, migration or edge-function change.

## Done

- **Major P6** (`student/StudentOverviewTab.tsx`): the Ended / Other enrolments phone row gives the dates as two fields, From and To ("Now" with no end date), as the Enrolments tab does; neither is wider than its half of the row. Session rate is no longer `numeric` in that row: Money keeps the amount whole and its note ("class fee now ...") wraps inside its own half.
- **Consistency, time ranges** (`src/lib/classSlotsLine.ts`): the slot line writes "Mon 17:30–19:00" with an en dash, as the Schedule's boxes do (`TIME_RANGE_DASH`). New `slotParts` returns the slots as parts; the profile renders them instead of splitting the joined line.
