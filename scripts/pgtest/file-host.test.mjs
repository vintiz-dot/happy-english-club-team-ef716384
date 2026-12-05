// Which address the browser uses for the file service (src/lib/fileHost.ts, 5 Dec 2026).
import { makeWorkerPicker, quicker, OWN_MOUNT } from "../../src/lib/fileHost.ts";

let pass = 0, fail = 0;
const ok = (name, c, extra = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${name}${c ? "" : ` :: ${extra}`}`); c ? pass++ : fail++; };
const eq = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const SITE = "https://user.hanoienglish.com", OWN = `${SITE}${OWN_MOUNT}`, DEV = "https://hec-files.x.workers.dev";
const picker = (times, extra = {}) => {
  const asked = [];
  let t = 0;
  const pick = makeWorkerPicker({
    origin: SITE, hostname: "user.hanoienglish.com", fallback: DEV, now: () => t,
    probe: async (base) => { asked.push(base); const v = times[base === OWN ? "own" : "dev"]; if (v === "throw") throw new Error("offline"); return typeof v === "function" ? v() : v; },
    ...extra,
  });
  return { pick, asked, at: (ms) => { t = ms; } };
};

eq("the site's own address when both are alike", quicker(300, 280), "own");
eq("the Worker's address only when clearly quicker", quicker(900, 300), "fallback");
eq("the only one that answers", [quicker(null, 300), quicker(300, null), quicker(null, null)], ["fallback", "own", "fallback"]);

// The school's line on 5 Dec: the site's address quick, workers.dev slow.
let p = picker({ own: 350, dev: 6000 });
eq("the school's line: the site's own address", await p.pick(), OWN);
eq("each address is timed once", p.asked.sort(), [DEV, OWN].sort());
await p.pick(); await p.pick();
eq("and not again for ten minutes", p.asked.length, 2);

// Before the Worker is deployed with its route, the site answers a page there: never used.
p = picker({ own: null, dev: 400 });
eq("the route not there yet: the Worker's own address", await p.pick(), DEV);

// The other way round (another line, another day).
p = picker({ own: 5000, dev: 300 });
eq("the Worker's address when it is the quick one", await p.pick(), DEV);

// Measured again after ten minutes, behind the scenes.
let own = 300;
p = picker({ own: () => own, dev: 4000 });
eq("first: own", await p.pick(), OWN);
own = 9000; p.at(11 * 60_000);
eq("after ten minutes this request still goes by the last answer", await p.pick(), OWN);
await new Promise((r) => setTimeout(r, 5));
eq("and the next by the new measurement", await p.pick(), DEV);

// No network: the Worker's address, asked again after a minute, never on every request.
p = picker({ own: "throw", dev: "throw" });
eq("neither answers: the Worker's own address", await p.pick(), DEV);
await p.pick();
eq("not asked again at once", p.asked.length, 2);
p.at(61_000); await p.pick(); await new Promise((r) => setTimeout(r, 5));
eq("asked again after a minute", p.asked.length, 4);

// Two requests at once share one measurement.
p = picker({ own: 300, dev: 300 });
await Promise.all([p.pick(), p.pick(), p.pick()]);
eq("three requests at once: one measurement", p.asked.length, 2);

// Anywhere but the school site: workers.dev, nothing measured.
{
  const asked = [];
  const pick = makeWorkerPicker({ origin: "https://abc.happy-class-mate.pages.dev", hostname: "abc.happy-class-mate.pages.dev", fallback: DEV, probe: async (b) => { asked.push(b); return 1; } });
  eq("a preview uses the Worker's own address", await pick(), DEV);
  eq("and measures nothing", asked.length, 0);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
