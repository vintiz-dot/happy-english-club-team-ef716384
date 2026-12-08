/**
 * Who paid this bank transfer? A guess for Admin > Fix it, never a payment.
 *
 * bank-inflow calls guessPayer with the transfer and what it read: the children with their family and their
 * open bills, and earlier transfers an admin recorded (who paid them). Nothing here reads or writes anything.
 * The admin always presses the button that records the payment; the guess only fills in the form.
 *
 * Clues, each worth points:
 *   - a child's whole name in the message (accents ignored)                     4
 *     (otherwise one uncommon word of a child's name                            2)
 *   - an uncommon word of the family's name in the message                      3
 *     (names here are short nicknames, "Tom's Family", "Jessica": banking words, fee words,
 *     "family" and the commonest Vietnamese family and middle names never count)
 *   - the message reads like one an admin recorded for this payer before        3
 *     (two or more of the same uncommon words: parents write the same way each month)
 *   - the amount is exactly what the payer still owes for a month              2
 * The best payer is named only with 3 points or more and 2 ahead of the next, so a common given name or an
 * amount many families owe names nobody.
 *
 * Imports nothing, so a bun suite can run it as it is (scripts/bankMatch.test.ts).
 */

export interface MatchChild {
  id: string;
  name: string;
  familyId: string | null;
  familyName: string | null;
}

/** What a child still owes on one month's bill: monthPayable minus the recorded payment, 0 or more. */
export interface MatchBill {
  studentId: string;
  month: string;
  owes: number;
}

/** An earlier transfer an admin recorded: what it said, and who paid it. */
export interface MatchPast {
  content: string;
  familyId: string | null;
  studentId: string | null;
}

export interface PayerGuess {
  familyId: string | null;
  /** Set only for a child with no family. */
  studentId: string | null;
  month: string;
  /** Plain words for the admin: why this payer. */
  why: string;
  score: number;
}

/** Lower case, accents and đ gone, anything but letters and digits a space, single spaces. */
export function plain(s: string | null | undefined): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Words that say nothing about who paid: banking words, fee words and the commonest Vietnamese family names. */
const COMMON = new Set([
  "chuyen", "tien", "ck", "ct", "nd", "tk", "so", "gd", "ma", "giao", "dich", "ngan", "hang", "tai", "khoan",
  "hoc", "phi", "thang", "lop", "be", "con", "cho", "va", "den", "tu", "tra", "dong", "nop", "tieng", "anh",
  "english", "hec", "club", "happy", "fee", "fees", "tuition", "month", "transfer", "ibft", "mbvcb", "ft",
  "nguyen", "tran", "le", "pham", "hoang", "huynh", "phan", "vu", "vo", "dang", "bui", "do", "ho", "ngo",
  "duong", "ly", "thi", "van", "duc", "family", "gia", "dinh", "nha", "the", "and", "for", "from",
]);

function words(s: string): string[] {
  return plain(s).split(" ").filter((w) => w.length >= 2);
}

/** Uncommon words (3+ letters, no digits) of a message, for "reads like an earlier one". */
function telling(s: string): Set<string> {
  return new Set(words(s).filter((w) => w.length >= 3 && !/\d/.test(w) && !COMMON.has(w)));
}

/** Does `phrase` appear in `text` as whole words? Both already plain. */
function hasPhrase(text: string, phrase: string): boolean {
  if (!phrase) return false;
  return ` ${text} `.includes(` ${phrase} `);
}

function monthAfter(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** The Hanoi month of a moment. */
export function hanoiMonth(at: Date): string {
  const d = new Date(at.getTime() + 7 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** The months a transfer may be for: its own Hanoi month and the one before. */
export function candidateMonths(at: Date): string[] {
  const m = hanoiMonth(at);
  return [m, monthAfter(m, -1)];
}

export function guessPayer(
  transfer: { content: string | null; amount: number; at: Date },
  children: MatchChild[],
  bills: MatchBill[],
  past: MatchPast[],
): PayerGuess | null {
  const text = plain(transfer.content);
  const months = candidateMonths(transfer.at);
  const textTelling = telling(transfer.content ?? "");
  const textWords = new Set(text.split(" "));

  // One payer per family; a child without a family pays alone.
  type Payer = { key: string; familyId: string | null; studentId: string | null; label: string; childIds: string[]; familyName: string | null; childNames: string[] };
  const payers = new Map<string, Payer>();
  for (const c of children) {
    const key = c.familyId ? `f:${c.familyId}` : `s:${c.id}`;
    const p = payers.get(key) ?? {
      key, familyId: c.familyId, studentId: c.familyId ? null : c.id, label: c.familyId ? (c.familyName ?? c.name) : c.name,
      childIds: [], familyName: c.familyName, childNames: [],
    };
    p.childIds.push(c.id);
    p.childNames.push(c.name);
    payers.set(key, p);
  }

  const scored: { p: Payer; score: number; why: string[]; month: string }[] = [];
  for (const p of payers.values()) {
    let score = 0;
    const why: string[] = [];
    let named = false;
    for (const n of p.childNames) {
      const full = plain(n);
      if (telling(n).size > 0 && hasPhrase(text, full)) {
        score += 4; why.push(`the message names ${n.trim()}`); named = true;
        break;
      }
    }
    if (!named) {
      for (const n of p.childNames) {
        const hit = [...telling(n)].find((w) => textWords.has(w));
        if (hit) { score += 2; why.push(`the message says "${hit}" (${n.trim()})`); break; }
      }
    }
    const famHit = [...telling(p.familyName ?? "")].find((w) => textWords.has(w));
    if (famHit) {
      score += 3; why.push(`the message says "${famHit}" (${(p.familyName ?? "").trim()})`);
    }
    const before = past.filter((x) => (p.familyId ? x.familyId === p.familyId : x.studentId === p.studentId));
    if (before.some((x) => { const t = telling(x.content); let n = 0; for (const w of textTelling) if (t.has(w)) n++; return n >= 2; })) {
      score += 3; why.push("it reads like an earlier payment from them");
    }
    let month = months[0];
    for (const m of months) {
      const owes = bills.filter((b) => b.month === m && p.childIds.includes(b.studentId)).reduce((s, b) => s + Math.max(0, b.owes), 0);
      if (owes > 0 && owes === transfer.amount) {
        score += 2; why.push(`it is exactly what they owe for ${m}`); month = m;
        break;
      }
    }
    if (score > 0) scored.push({ p, score, why, month });
  }
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best || best.score < 3) return null;
  if (scored[1] && best.score - scored[1].score < 2) return null;
  const why = best.why.join(", and ");
  return {
    familyId: best.p.familyId,
    studentId: best.p.studentId,
    month: best.month,
    why: why.charAt(0).toUpperCase() + why.slice(1) + ".",
    score: best.score,
  };
}
