/**
 * Website sign-ups (hanoienglish.com's camp pre-registration and homepage enquiry form), as the admin list shows them.
 * Pure: imports nothing, so `website-signups-lib.test.mjs` runs it in node. The table and its rules are
 * `supabase/migrations/20261207180000_website_signups.sql`; the page is `pages/WebsiteSignups.tsx`.
 */

export type SignupStatus = "new" | "contacted" | "waitlist" | "enrolled" | "closed";
export type SignupKind = "camp" | "enquiry";

export interface SignupChild { name?: string; grade?: string; english?: string }

export interface WebsiteSignup {
  id: string;
  kind: SignupKind;
  camp_year: number | null;
  parent_name: string | null;
  phone: string;
  email: string | null;
  zalo: string | null;
  contact_by: "zalo" | "phone" | "email" | "whatsapp" | null;
  children: SignupChild[] | null;
  program: string | null;
  returning_family: boolean;
  message: string | null;
  lang: "en" | "vi";
  page: string | null;
  /** What brought the parent to the site (hanoienglish.com sends it): "fb-a", "ref", "web:google.com"... */
  source?: string | null;
  status: SignupStatus;
  admin_note: string | null;
  handled_at: string | null;
  created_at: string;
}

export const STATUSES: { value: SignupStatus; label: string; tone: "neutral" | "success" | "warn" | "brass" }[] = [
  { value: "new", label: "New", tone: "warn" },
  { value: "contacted", label: "Contacted", tone: "neutral" },
  { value: "waitlist", label: "Waiting list", tone: "brass" },
  { value: "enrolled", label: "Enrolled", tone: "success" },
  { value: "closed", label: "Closed", tone: "neutral" },
];

export const statusOf = (s: string) => STATUSES.find((x) => x.value === s) ?? STATUSES[0];

const ENGLISH: Record<string, string> = {
  new: "just starting",
  some: "talks in short sentences",
  confident: "confident speaker",
  unsure: "family not sure",
};

/** "Minh, Grade 3, talks in short sentences" */
export function childLine(c: SignupChild): string {
  const parts = [c.name?.trim() || "A child"];
  if (c.grade?.trim()) parts.push(/^\d+$/.test(c.grade.trim()) ? `Grade ${c.grade.trim()}` : c.grade.trim());
  if (c.english && ENGLISH[c.english]) parts.push(ENGLISH[c.english]);
  return parts.join(", ");
}

export function childrenOf(s: Pick<WebsiteSignup, "children">): SignupChild[] {
  return Array.isArray(s.children) ? s.children.filter((c) => c && typeof c === "object") : [];
}

/** Digits a Zalo link takes: a Vietnamese number as typed locally (0975 679 889 -> 0975679889); +84 becomes 0. */
export function zaloNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let d = phone.replace(/[^0-9+]/g, "");
  if (d.startsWith("+84")) d = "0" + d.slice(3);
  else if (d.startsWith("84") && d.length === 11) d = "0" + d.slice(2);
  d = d.replace(/\+/g, "");
  return /^0\d{9}$/.test(d) ? d : null;
}

export const zaloLink = (phone: string | null | undefined) => {
  const n = zaloNumber(phone);
  return n ? `https://zalo.me/${n}` : null;
};

export const telLink = (phone: string) => `tel:${phone.replace(/[^0-9+]/g, "")}`;

/** WhatsApp wants the international number without "+"; a local Vietnamese 0... becomes 84... */
export function whatsappLink(phone: string): string | null {
  let d = phone.replace(/[^0-9+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (/^0\d{9}$/.test(d)) d = "84" + d.slice(1);
  return /^\d{8,15}$/.test(d) ? `https://wa.me/${d}` : null;
}

export const CONTACT_LABEL: Record<string, string> = {
  zalo: "Zalo",
  phone: "a phone call",
  email: "email",
  whatsapp: "WhatsApp",
};

/**
 * "Came from" in plain words. The site tags ad links with ?src=<channel>-<version> (fb-a, gg-search, ref-lan...),
 * so the channel is the part before the first "-" and the version, if any, follows in brackets.
 */
const CHANNEL: Record<string, string> = {
  fb: "Facebook or Instagram ad", facebook: "Facebook or Instagram ad", ig: "Facebook or Instagram ad", instagram: "Facebook or Instagram ad",
  gg: "Google ad", "google-ads": "Google ad", gads: "Google ad",
  gbp: "Google Maps profile", maps: "Google Maps profile",
  ref: "A friend's link", referral: "A friend's link",
  zalo: "Zalo", rc: "Reading Club", flyer: "A flyer",
};
const SITES: [RegExp, string][] = [
  [/(^|\.)google\./, "Google search"], [/(^|\.)bing\.com$/, "Bing search"], [/(^|\.)coccoc\.com$/, "Cốc Cốc search"],
  [/(^|\.)(facebook|fb|instagram)\.com$|^l\.facebook\.com$|^m\.facebook\.com$/, "Facebook or Instagram (not an ad)"],
  [/(^|\.)zalo\.me$|(^|\.)zaloapp\.com$/, "Zalo"], [/(^|\.)youtube\.com$/, "YouTube"], [/(^|\.)kiddihub\./, "KiddiHub"],
];
export function sourceLabel(src: string | null | undefined): string | null {
  const t = (src ?? "").trim().toLowerCase();
  if (!t) return null;
  if (t.startsWith("web:")) {
    const host = t.slice(4).replace(/^www\./, "");
    const hit = SITES.find(([re]) => re.test(host));
    return hit ? hit[1] : `The website ${host}`;
  }
  if (CHANNEL[t]) return CHANNEL[t];
  const i = t.indexOf("-");
  if (i > 0 && CHANNEL[t.slice(0, i)]) return `${CHANNEL[t.slice(0, i)]} (${t.slice(i + 1)})`;
  return t;
}

/** "Camp 2027" or "Enquiry: IELTS – Sun Class" */
export function whatLine(s: Pick<WebsiteSignup, "kind" | "camp_year" | "program">): string {
  if (s.kind === "camp") return `Summer camp ${s.camp_year ?? ""}`.trim();
  return s.program ? `Enquiry: ${s.program}` : "Enquiry";
}

const cell = (v: unknown) => {
  const t = v === null || v === undefined ? "" : String(v);
  // A cell that starts with = + - @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@]/.test(t) ? "'" + t : t;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** The list as CSV for a spreadsheet, newest first as shown. */
export function toCsv(rows: WebsiteSignup[]): string {
  const head = ["Received", "What", "Status", "Parent", "Phone", "Email", "Contact by", "Children", "Returning 2026 family", "Message", "Language", "Staff note", "Came from"];
  const lines = rows.map((r) => [
    r.created_at, whatLine(r), statusOf(r.status).label, r.parent_name, r.phone, r.email,
    r.contact_by ? CONTACT_LABEL[r.contact_by] : "", childrenOf(r).map(childLine).join("; "),
    r.returning_family ? "yes" : "", r.message, r.lang === "vi" ? "Vietnamese" : "English", r.admin_note,
    sourceLabel(r.source) ?? "",
  ].map(cell).join(","));
  return [head.join(","), ...lines].join("\r\n");
}
