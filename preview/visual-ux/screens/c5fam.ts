// Aurelia C5 FAM (R8-FAMILY): the family states, each with its own screen id so a shot opens ON the state, in the first
// screen at 390 and 1280 px (R8: most C4 shots were byte-identical to the default because the states sat below it).
// Open as  http://localhost:<port>/?screen=<id>&<flags>   (flags of c4fam.ts all work; these are the additions)
//
//   c5fam-tuition   c4fam-tuition (Khôi's statement, three left children) wrapped with a scroll to a part:
//                     &at=left     the part "Children who have left" (#left-children)
//                     &at=lessons  the lesson list (#tuition-lessons)
//                     &at=bill     the figure ("To pay now", #tuition-total)
//                   When &at is absent it defaults to the part the flags are about: &left=... / &current=none -> left,
//                   &marks=... / &free=1 -> lessons. The page is scrolled once it is drawn (and again 0.5 s later).
//                     &link=left                       Lê Gia Huy's OWN month, with its bill (no month in the address)
//                     &link=left&nobill=1              his month with no bill: "had no lessons ... no bill", no download
//                     &current=none                    every child has left: the note, then the three bills
//                     &current=none&left=owing         one left child: his bill opens directly
//                     &current=none&left=fail&known=1  the left read failed: "could not check ... Try again", never
//                                                      "No children are linked"
//                     &left=fail&known=1               the failed part under Khôi's statement (said: this session knew)
//                     &left=owing                      Khôi's statement with the line "A bill for Lê Gia Huy, who has
//                                                      left, is still to pay" under his name (R8 Minor 4)
//   c5fam-reports   c4fam-reports; &roster=failnow shows the RetryNote ("could not be loaded ... Try again") on the page
//   c5fam-home      the family home (the id the R8 shot list called family-home does not exist: it is family-portrait,
//                   path /family/dashboard); same flags as family-portrait (&kids=1, &alike=1, &long=1)
import { param } from "../helpers";
import { C4_FAM_SCREENS } from "./c4fam";
import { FAMILY_SCREENS } from "./family";
import type { ScreenDef } from "./types";

/** The element a flag set is about (an explicit &at= wins). */
const anchorFor = (): string | null => {
  const at = param("at");
  if (at === "left") return "left-children";
  if (at === "lessons") return "tuition-lessons";
  if (at === "bill") return "tuition-total";
  if (at) return null;
  if (param("current") === "none" || param("left")) return "left-children";
  if (param("marks") || param("free") === "1") return "tuition-lessons";
  return null;
};

let scrollScheduled = false;
/** Polls (100 ms, up to 8 s) for the element, scrolls it to the top of the window, and once more after layout settles. */
function scheduleScroll(id: string) {
  if (scrollScheduled || typeof window === "undefined") return;
  scrollScheduled = true;
  let tries = 0;
  const go = () => {
    const el = document.getElementById(id);
    if (!el) return false;
    el.style.scrollMarginTop = "96px"; // under the sticky header
    el.scrollIntoView({ block: "start", behavior: "auto" });
    return true;
  };
  const timer = window.setInterval(() => {
    tries += 1;
    if (go()) {
      window.clearInterval(timer);
      window.setTimeout(go, 500);
    } else if (tries > 80) {
      window.clearInterval(timer);
    }
  }, 100);
}

const tuition = C4_FAM_SCREENS["c4fam-tuition"];

export const C5_FAM_SCREENS: Record<string, ScreenDef> = {
  "c5fam-tuition": {
    ...tuition,
    build: () => {
      const part = tuition.build();
      const id = anchorFor();
      if (id) scheduleScroll(id);
      return part;
    },
  },
  "c5fam-reports": { ...C4_FAM_SCREENS["c4fam-reports"] },
  "c5fam-home": { ...FAMILY_SCREENS["family-portrait"] },
};
