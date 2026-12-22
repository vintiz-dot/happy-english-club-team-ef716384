/**
 * _lib/chat-rag.ts — Layer 2: Hybrid RAG Pipeline with Citation & Confidence Gating.
 *
 * Architecture:
 *   1. Versioned document chunks (`rag/hec-knowledge-base.v1.yaml`) validated
 *      at load time with strict schema checks (`source_id`, `section`, `version`,
 *      `allowed_roles`, `updated_at`, `content`).
 *   2. Zero-Trust Default-Deny RBAC Metadata Pre-Filter: chunks whose
 *      `allowed_roles` exclude the verified caller's role are dropped BEFORE
 *      scoring or ranking, so privileged operational/financial rules never leak.
 *   3. Hybrid Retrieval:
 *      - Lexical Okapi BM25 over normalized English + accent-folded Vietnamese
 *        tokens & section titles (normalized against query max-BM25 ceiling).
 *      - Dense 128-dim L2-normalized semantic concept + character/word n-gram
 *        embeddings with cosine similarity (plus optional external dense vector
 *        hook when `opts.queryEmbedding` is supplied).
 *   4. Cross-Feature Reranker + Specific-Anchor Coverage Penalty: boosts exact
 *      phrase/section alignment and penalizes queries with out-of-domain anchor
 *      nouns so unanswerable questions drop cleanly below threshold.
 *   5. Confidence Gating: if no chunk clears `MIN_RERANK_SCORE`, returns an
 *      explicit `NO_VERIFIED_CONTEXT` abstention signal with `chunks: []`.
 */
import { computeConfigHash, foldName, type AssistantRole } from "./chat-context.ts";

export class KnowledgeBaseValidationError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(`Invalid knowledge base configuration: ${issues.join("; ")}`);
    this.name = "KnowledgeBaseValidationError";
    this.issues = issues;
  }
}

export interface KnowledgeChunk {
  id: string;
  source_id: string;
  section: string;
  version: string;
  updated_at: string;
  allowed_roles: AssistantRole[];
  keywords: string[];
  content: string;
  embedding: number[];
}

export interface ValidatedKnowledgeBase {
  schema_version: string;
  version: string;
  updated_at: string;
  hash: string;
  chunks: KnowledgeChunk[];
}

export interface RetrievedChunk {
  id: string;
  source_id: string;
  section: string;
  version: string;
  updated_at: string;
  citation: string;
  lexical_score: number;
  vector_score: number;
  rerank_score: number;
  content: string;
}

export interface RagSearchResult {
  status: "VERIFIED_CONTEXT" | "NO_VERIFIED_CONTEXT";
  kb_version: string;
  confidence_gated: boolean;
  top_score: number;
  threshold: number;
  rbac_filtered_out: number;
  chunks: RetrievedChunk[];
  instruction: string;
}

export const DEFAULT_MIN_RERANK_SCORE = 0.32;
export const EMBEDDING_DIM = 128;

const VALID_ROLES = new Set<AssistantRole>(["student", "family", "teacher", "admin"]);

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "can", "could", "did", "do", "does",
  "for", "from", "get", "give", "have", "has", "how", "i", "if", "in", "into", "is", "it",
  "its", "me", "my", "much", "many", "no", "not", "of", "on", "or", "our", "please", "should",
  "so", "tell", "that", "the", "their", "them", "there", "these", "this", "to", "up", "us",
  "was", "we", "what", "when", "where", "which", "who", "why", "will", "with", "would", "you",
  "your", "about", "any", "per", "open", "work", "works",
  // Vietnamese common function words
  "la", "va", "cua", "cho", "co", "khong", "nhu", "nao", "bao", "nhieu", "gi", "o", "dau",
  "khi", "thi", "duoc", "minh", "ban", "con", "be", "vay", "nhe", "giup",
]);

/** Brand words appear in almost every question; excluded from specific-intent coverage so out-of-domain queries abstain. */
const UBIQUITOUS_BRAND_WORDS = new Set([
  "happy", "english", "club", "hec", "school", "centre", "center", "hanoi",
  "trung", "tam", "tieng", "anh",
]);

/** Bilingual concept groups mapped onto dimensions 0..23 of the 128-dim semantic vector. */
const SEMANTIC_CONCEPTS: string[][] = [
  ["tuition", "fee", "fees", "price", "cost", "rate", "bill", "invoice", "hoc", "phi", "210", "260", "dong", "vnd"],
  ["90", "120", "minute", "minutes", "session", "lesson", "lessons", "book", "books"],
  ["ela", "common", "core", "curriculum", "programme", "programmes", "program", "programs", "grade", "age", "ages"],
  ["ielts", "rubric", "rubrics", "essay", "essays", "paragraph", "debate", "reading", "writing"],
  ["steam", "robotics", "victor", "licence", "license", "washington", "department", "education"],
  ["discount", "discounts", "sibling", "second", "child", "referral", "credit", "5", "95"],
  ["excused", "absence", "absences", "absent", "canceled", "cancelled", "recalculated", "readjust"],
  ["saturday", "weekend", "club", "14", "16", "drop", "free"],
  ["summer", "camp", "2027", "jun", "june", "jul", "july", "lunch", "weekly", "10", "trai", "he"],
  ["address", "location", "alley", "242", "lang", "dong", "da", "dia", "chi"],
  ["phone", "zalo", "contact", "0975", "679", "889", "facebook", "trial"],
  ["opening", "hours", "hour", "monday", "friday", "sunday", "17", "21", "13", "19", "22", "gio", "mo", "cua"],
  ["report", "reports", "progress", "portal", "homework", "leaderboard", "points", "privacy", "cefr"],
  ["attendance", "held", "scheduled", "payroll", "lark", "mic", "mics", "recorder", "voice", "15"],
  ["closed", "frozen", "tuition_frozen", "snapshot", "snapshots", "override", "overrides", "administrator", "governance", "audit"],
];

export function stemToken(tok: string): string {
  if (tok.length > 5 && tok.endsWith("ies")) return tok.slice(0, -3) + "y";
  if (tok.length > 5 && tok.endsWith("ing")) return tok.slice(0, -3);
  if (tok.length > 4 && tok.endsWith("es") && !tok.endsWith("ses")) return tok.slice(0, -2);
  if (tok.length > 3 && tok.endsWith("s") && !tok.endsWith("ss") && !tok.endsWith("ts")) return tok.slice(0, -1);
  return tok;
}

export function tokenizeRag(text: string): { all: string[]; specific: string[] } {
  const cleaned = String(text ?? "")
    .replace(/%/g, " percent ")
    .replace(/₫/g, " vnd ")
    .replace(/(\d)[.,](\d{3})/g, "$1$2");
  const folded = foldName(cleaned);
  if (!folded) return { all: [], specific: [] };
  const raw = folded.split(/\s+/).filter((t) => t.length >= 2 || /^\d+$/.test(t));
  const all = raw.filter((t) => !STOPWORDS.has(t)).map(stemToken);
  const specific = all.filter((t) => !UBIQUITOUS_BRAND_WORDS.has(t));
  return { all, specific };
}

function hashSlot(str: string, seed: number, slots: number): { idx: number; sign: number } {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return { idx: h % slots, sign: (h & 1) === 0 ? 1 : -1 };
}

/**
 * Computes a deterministic 128-dim L2-normalized dense semantic embedding vector
 * combining bilingual concept activations (dims 0..23) and signed feature-hashed
 * word stems, bigrams, and character 4-grams (dims 24..127).
 */
export function computeDenseSemanticEmbedding(text: string): number[] {
  const vec = new Array<number>(EMBEDDING_DIM).fill(0);
  const { all, specific } = tokenizeRag(text);
  const tokens = specific.length ? specific : all;
  const tokenSet = new Set(tokens);

  // Dimensions 0..23: Bilingual semantic concept activations
  for (let c = 0; c < SEMANTIC_CONCEPTS.length && c < 24; c++) {
    let hits = 0;
    for (const kw of SEMANTIC_CONCEPTS[c]) {
      const sk = stemToken(kw);
      if (tokenSet.has(sk)) hits++;
    }
    if (hits > 0) vec[c] = 1.6 * Math.min(2.5, 1 + Math.log1p(hits));
  }

  // Dimensions 24..127 (104 hashed semantic & lexical n-gram slots)
  const HASH_OFFSET = 24;
  const HASH_SLOTS = EMBEDDING_DIM - HASH_OFFSET;

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const s1 = hashSlot(`w:${t}`, 0x811c9dc5, HASH_SLOTS);
    vec[HASH_OFFSET + s1.idx] += 1.25 * s1.sign;

    if (i + 1 < tokens.length) {
      const bg = `${t}_${tokens[i + 1]}`;
      const sb = hashSlot(`b:${bg}`, 0x9e3779b9, HASH_SLOTS);
      vec[HASH_OFFSET + sb.idx] += 0.9 * sb.sign;
    }

    if (t.length >= 4) {
      for (let g = 0; g <= t.length - 4; g++) {
        const gram = t.slice(g, g + 4);
        const sg = hashSlot(`g:${gram}`, 0x85ebca6b, HASH_SLOTS);
        vec[HASH_OFFSET + sg.idx] += 0.35 * sg.sign;
      }
    }
  }

  let normSq = 0;
  for (let i = 0; i < EMBEDDING_DIM; i++) normSq += vec[i] * vec[i];
  const norm = Math.sqrt(normSq);
  if (norm > 1e-9) {
    for (let i = 0; i < EMBEDDING_DIM; i++) vec[i] /= norm;
  }
  return vec;
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const len = Math.min(a.length, b.length);
  if (!len) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 1e-9 ? Math.max(0, Math.min(1, dot / denom)) : 0;
}

function unquote(s: string): string {
  const t = s.trim();
  if (t.length >= 2 && ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")))) {
    return t.slice(1, -1);
  }
  return t;
}

/**
 * Parses and strictly validates `rag/hec-knowledge-base.v1.yaml`.
 */
export function parseAndValidateKnowledgeBaseYaml(yamlText: string): ValidatedKnowledgeBase {
  const lines = String(yamlText ?? "").replace(/\r\n/g, "\n").split("\n");
  let schemaVersion = "";
  let version = "";
  let updatedAt = "";
  const rawChunks: Record<string, string>[] = [];
  let current: Record<string, string> | null = null;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      i++;
      continue;
    }
    const indent = line.search(/\S/);
    if (indent === 0) {
      current = null;
      const idx = trimmed.indexOf(":");
      if (idx > 0) {
        const k = trimmed.slice(0, idx).trim();
        const v = unquote(trimmed.slice(idx + 1));
        if (k === "schema_version") schemaVersion = v;
        else if (k === "version") version = v;
        else if (k === "updated_at") updatedAt = v;
      }
      i++;
      continue;
    }

    if (trimmed.startsWith("- id:")) {
      current = { id: unquote(trimmed.slice(5)) };
      rawChunks.push(current);
      i++;
      continue;
    }

    if (current) {
      const idx = trimmed.indexOf(":");
      if (idx > 0) {
        const k = trimmed.slice(0, idx).trim();
        const rest = trimmed.slice(idx + 1).trim();
        if (rest === "|-" || rest === "|") {
          i++;
          const block: string[] = [];
          let bIndent: number | null = null;
          while (i < lines.length) {
            const bl = lines[i];
            if (!bl.trim()) {
              block.push("");
              i++;
              continue;
            }
            const bi = bl.search(/\S/);
            if (bi <= indent) break;
            if (bIndent === null) bIndent = bi;
            block.push(bl.slice(Math.min(bi, bIndent)));
            i++;
          }
          while (block.length && block[block.length - 1] === "") block.pop();
          current[k] = block.join("\n");
          continue;
        } else {
          current[k] = unquote(rest);
        }
      }
    }
    i++;
  }

  const issues: string[] = [];
  if (schemaVersion !== "hec.knowledge_base.v1") issues.push(`schema_version must be "hec.knowledge_base.v1"`);
  if (!/^\d+\.\d+\.\d+$/.test(version)) issues.push(`version must be semver`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(updatedAt)) issues.push(`updated_at must be YYYY-MM-DD`);
  if (!rawChunks.length) issues.push(`chunks must contain at least one document chunk`);

  const seenIds = new Set<string>();
  const chunks: KnowledgeChunk[] = [];

  for (const rc of rawChunks) {
    const id = String(rc.id ?? "").trim();
    const source_id = String(rc.source_id ?? "").trim();
    const section = String(rc.section ?? "").trim();
    const cVer = String(rc.version ?? "").trim();
    const cUpd = String(rc.updated_at ?? "").trim();
    const content = String(rc.content ?? "").trim();
    const rolesRaw = String(rc.allowed_roles ?? "")
      .split(",")
      .map((r) => r.trim() as AssistantRole)
      .filter(Boolean);
    const keywords = String(rc.keywords ?? "")
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);

    if (!id || seenIds.has(id)) issues.push(`duplicate or missing chunk id "${id}"`);
    seenIds.add(id);
    if (!source_id) issues.push(`chunk "${id}" missing source_id`);
    if (!section) issues.push(`chunk "${id}" missing section`);
    if (!/^\d+\.\d+\.\d+$/.test(cVer)) issues.push(`chunk "${id}" invalid version`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cUpd)) issues.push(`chunk "${id}" invalid updated_at`);
    if (!rolesRaw.length || rolesRaw.some((r) => !VALID_ROLES.has(r))) {
      issues.push(`chunk "${id}" has invalid allowed_roles`);
    }
    if (content.length < 40) issues.push(`chunk "${id}" content is too short`);

    const fullIndexText = `${section} ${keywords.join(" ")} ${content}`;
    chunks.push({
      id,
      source_id,
      section,
      version: cVer,
      updated_at: cUpd,
      allowed_roles: rolesRaw,
      keywords,
      content,
      embedding: computeDenseSemanticEmbedding(fullIndexText),
    });
  }

  if (issues.length) throw new KnowledgeBaseValidationError(issues);

  return {
    schema_version: schemaVersion,
    version,
    updated_at: updatedAt,
    hash: computeConfigHash(yamlText),
    chunks,
  };
}

/**
 * Exact embedded copy of `rag/hec-knowledge-base.v1.yaml`.
 * `npm run eval` asserts byte-for-byte equality with `rag/hec-knowledge-base.v1.yaml`.
 */
export const HEC_KB_YAML_V1 = `# Happy English Club — Verified School Handbook & Governance Knowledge Base
# Schema: hec.knowledge_base.v1
# Grounded strictly in verified HEC facts (.agents/product-marketing.md & docs/agents/*.md).

schema_version: "hec.knowledge_base.v1"
version: "1.0.0"
updated_at: "2026-12-22"

chunks:
  - id: "kb-programmes-01"
    source_id: "hec-handbook-v1"
    section: "Programmes & Curriculum"
    version: "1.0.0"
    updated_at: "2026-12-22"
    allowed_roles: "student,family,teacher,admin"
    keywords: "programmes,curriculum,age groups,common core,ela,english language arts,ielts,steam,robotics,books,rubrics,class size,licensed,victor"
    content: |-
      Happy English Club (HEC) teaches English the way American schools teach it for children in Đống Đa, Hanoi. We teach English Language Arts (ELA) aligned to the US Common Core from age 4 to Grade 12, plus a dedicated IELTS path and STEAM & Robotics. Children read real books, write paragraphs and essays marked with rubrics, and discuss, debate, and present. Lead teacher Victor holds a Washington, D.C. (USA) teaching licence, supported by foreign and Vietnamese teaching assistants with degrees in English or education. HEC is licensed by the Hanoi Department of Education and Training, and term classes normally have up to 12 children per class (with select classes such as Mars configured up to 14).

  - id: "kb-tuition-02"
    source_id: "hec-handbook-v1"
    section: "Tuition & Lesson Fees"
    version: "1.0.0"
    updated_at: "2026-12-22"
    allowed_roles: "student,family,teacher,admin"
    keywords: "tuition,fee,price,cost,rate,session,lesson,90-minute,120-minute,ela,ielts,210000,260000,book fees,monthly bill,hoc phi"
    content: |-
      Happy English Club charges on a pay-per-lesson-held basis: a monthly tuition bill reflects the lessons actually held in that month. The standard fee is 210.000 ₫ (210,000₫) per 90-minute ELA lesson, and 260.000 ₫ (260,000₫) per 120-minute IELTS lesson. There are no book fees at the moment. Individual classes or enrolments may carry custom rates or assigned discounts as shown on the family's invoice.

  - id: "kb-discounts-03"
    source_id: "hec-handbook-v1"
    section: "Discounts & Excused Absences"
    version: "1.0.0"
    updated_at: "2026-12-22"
    allowed_roles: "student,family,teacher,admin"
    keywords: "discount,sibling,second child,5%,referral,95%,excused,absence,absent,canceled,cancelled,billing rule,readjust"
    content: |-
      Families with more than one child enrolled receive a 5% second-child sibling discount (unless a sibling-discount hold applies while a separate promotional discount is active). Families can also earn referral credit of up to 95%. When a child's attendance mark for a lesson is Excused, or when a class session is Canceled, that lesson is not charged on the monthly tuition bill and the month's bill is recalculated accordingly.

  - id: "kb-clubs-camps-04"
    source_id: "hec-handbook-v1"
    section: "Saturday Reading Club & Summer Camp"
    version: "1.0.0"
    updated_at: "2026-12-22"
    allowed_roles: "student,family,teacher,admin"
    keywords: "saturday,reading club,free,weekend,14:00,16:00,summer camp,2027,june,july,weekly fee,10000000,lunch,trai he"
    content: |-
      Happy English Club hosts a free Saturday Reading Club from 14:00 to 16:00 for children of all ages, with drop-ins welcome at no charge. Summer Camp 2027 runs from Monday 7 Jun to 31 Jul 2027, Monday to Friday 08:00–17:00 with lunch included and up to 15 seats per camp class (free pre-registration). The standard Summer Camp 2027 weekly fee is 10.000.000 ₫ (10,000,000₫) per week, with reduced rates available for current HEC students and groups.

  - id: "kb-contact-05"
    source_id: "hec-handbook-v1"
    section: "Location, Contact & Opening Hours"
    version: "1.0.0"
    updated_at: "2026-12-22"
    allowed_roles: "student,family,teacher,admin"
    keywords: "address,location,alley 242 lang,dong da,hanoi,phone,zalo,0975 679 889,opening hours,open,trial class,facebook,dia chi,gio mo cua"
    content: |-
      Happy English Club (Google Business Profile: Hanoi Happy English Center) is located at No. 25, Alley 242 Láng, Đống Đa, Hanoi. Phone and Zalo: 0975 679 889. Facebook: facebook.com/happyenglishclubhanoi. Opening hours are Monday–Friday 17:00–21:00, Saturday 13:00–19:00, and Sunday 17:00–22:00. New families can contact the school via Zalo to arrange a free trial class and open classroom visit.

  - id: "kb-family-portal-06"
    source_id: "hec-handbook-v1"
    section: "Reports, Homework & Family Portal"
    version: "1.0.0"
    updated_at: "2026-12-22"
    allowed_roles: "student,family,teacher,admin"
    keywords: "lesson report,progress report,homework,family portal,zalo updates,privacy,leaderboard,points,cefr,approved"
    content: |-
      Through the Happy English Club Family Portal and Zalo updates, families can view teacher-approved lesson reports, published monthly progress reports, homework assignments and grades, attendance records, and class points leaderboards. AI-generated drafts for homework feedback, vocabulary scans, and CEFR level assessments remain staff-only until reviewed and approved by a teacher. For privacy, families only see their own children's records, while classmates appear on the class points board by name, avatar, and points only.

  - id: "kb-teacher-ops-07"
    source_id: "hec-staff-ops-v1"
    section: "Teacher Attendance, Voice & Lesson Reports"
    version: "1.0.0"
    updated_at: "2026-12-22"
    allowed_roles: "teacher,admin"
    keywords: "mark-attendance,held,scheduled,payroll,lark mics,recorder,voiceprints,lesson report lines,15 minutes"
    content: |-
      Staff operational policy: Saving past register marks through mark-attendance transitions a Scheduled session to Held, which counts toward teacher payroll; advance absence marks for today or future dates use checked register marks so upcoming sessions are not marked Held early. Each child's section of a lesson report is built strictly from that child's confirmed spoken turns, Lark microphone audio is cut 15 minutes after lesson end, and automatic report drafting waits for Lark mic uploads to finish.

  - id: "kb-admin-governance-08"
    source_id: "hec-ops-governance-v1"
    section: "Closed Months & Money Overrides"
    version: "1.0.0"
    updated_at: "2026-12-22"
    allowed_roles: "admin"
    keywords: "closed month,closed monthly bills,frozen,frozen invoices,tuition_frozen,monthly_finance_snapshots,money_change_preview,money_change_overrides,second administrator,audit reason,override"
    content: |-
      Admin financial governance policy: Once a billing month has an active monthly_finance_snapshots closure or an invoice has tuition_frozen enabled, its stored bill stands and automated recalculations or standard chat setup plans cannot rewrite that closed month. Any adjustment touching an issued, paid, frozen, or closed bill goes through money_change_preview and money_change_checked, recording an explicit audit reason in money_change_overrides, and high-tier changes require approval from a second administrator.
`;

export const ACTIVE_KNOWLEDGE_BASE: ValidatedKnowledgeBase = parseAndValidateKnowledgeBaseYaml(HEC_KB_YAML_V1);
export const ACTIVE_KB_VERSION: string = ACTIVE_KNOWLEDGE_BASE.version;
export const ACTIVE_KB_HASH: string = ACTIVE_KNOWLEDGE_BASE.hash;

/**
 * Hybrid RAG search with default-deny role metadata filtering, normalized BM25 +
 * dense semantic vector cosine similarity, cross-feature reranking, inline
 * source citations, and `NO_VERIFIED_CONTEXT` confidence gating.
 */
export function searchKnowledgeBase(
  query: string,
  opts: {
    role: AssistantRole;
    topK?: number;
    minScore?: number;
    kb?: ValidatedKnowledgeBase;
    queryEmbedding?: number[];
  },
): RagSearchResult {
  const kb = opts.kb ?? ACTIVE_KNOWLEDGE_BASE;
  const topK = Math.max(1, Math.min(opts.topK ?? 3, 6));
  const threshold = opts.minScore ?? DEFAULT_MIN_RERANK_SCORE;
  const callerRole = opts.role;

  // Default-deny RBAC metadata filter BEFORE retrieval scoring
  if (!VALID_ROLES.has(callerRole)) {
    return {
      status: "NO_VERIFIED_CONTEXT",
      kb_version: kb.version,
      confidence_gated: true,
      top_score: 0,
      threshold,
      rbac_filtered_out: kb.chunks.length,
      chunks: [],
      instruction:
        "NO_VERIFIED_CONTEXT: Caller holds no verified role. Abstain and ask them to sign in or contact the school office.",
    };
  }

  const permittedChunks = kb.chunks.filter((c) => c.allowed_roles.includes(callerRole));
  const rbacFilteredOut = kb.chunks.length - permittedChunks.length;

  const qTokens = tokenizeRag(query);
  const queryTerms = qTokens.specific.length ? qTokens.specific : qTokens.all;
  if (!queryTerms.length || !permittedChunks.length) {
    return {
      status: "NO_VERIFIED_CONTEXT",
      kb_version: kb.version,
      confidence_gated: true,
      top_score: 0,
      threshold,
      rbac_filtered_out: rbacFilteredOut,
      chunks: [],
      instruction:
        "NO_VERIFIED_CONTEXT: No verified school policy chunks matched this query above the confidence threshold. State clearly what cannot be verified and offer escalation to 0975 679 889 (phone/Zalo) or the school office.",
    };
  }

  // Pre-tokenize permitted chunks for Okapi BM25
  const docTokensList = permittedChunks.map((c) => {
    const full = `${c.section} ${c.section} ${c.keywords.join(" ")} ${c.content}`;
    const toks = tokenizeRag(full);
    const list = toks.specific.length ? toks.specific : toks.all;
    const freq = new Map<string, number>();
    for (const t of list) freq.set(t, (freq.get(t) ?? 0) + 1);
    return { list, freq, sectionTokens: new Set(tokenizeRag(c.section).all) };
  });

  const N = permittedChunks.length;
  const avgDl = docTokensList.reduce((sum, d) => sum + d.list.length, 0) / Math.max(1, N);
  const k1 = 1.5;
  const b = 0.75;
  // Virtual out-of-corpus document prior (+12) so completely unknown query words carry high IDF weight in denominator
  const PRIOR_N = N + 12;

  const uniqueQueryTerms = [...new Set(queryTerms)];
  const idfByTerm = new Map<string, number>();
  let maxPossibleBm25 = 0;
  for (const qt of uniqueQueryTerms) {
    let df = 0;
    for (const d of docTokensList) {
      if (d.freq.has(qt)) df++;
    }
    const idf = Math.log(1 + (PRIOR_N - df + 0.5) / (df + 0.5));
    idfByTerm.set(qt, idf);
    maxPossibleBm25 += idf * ((k1 + 1) * 2) / (2 + k1);
  }

  const qEmbedding = opts.queryEmbedding ?? computeDenseSemanticEmbedding(query);

  const scored: RetrievedChunk[] = permittedChunks.map((chunk, idx) => {
    const doc = docTokensList[idx];
    const dl = doc.list.length;

    let rawBm25 = 0;
    let matchedTerms = 0;
    let sectionHits = 0;

    for (const qt of uniqueQueryTerms) {
      const tf = doc.freq.get(qt) ?? 0;
      const idf = idfByTerm.get(qt) ?? 0;
      if (tf > 0) {
        matchedTerms++;
        rawBm25 += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (dl / Math.max(1, avgDl)))));
      }
      if (doc.sectionTokens.has(qt)) sectionHits++;
    }

    const lexicalScore = maxPossibleBm25 > 0 ? Math.min(1, rawBm25 / maxPossibleBm25) : 0;
    const vectorScore = cosineSimilarity(qEmbedding, chunk.embedding);
    const coverage = uniqueQueryTerms.length > 0 ? matchedTerms / uniqueQueryTerms.length : 0;

    // Cross-Feature Reranker: fuses BM25, dense semantic similarity, query coverage, and section match,
    // while penalizing high proportions of unmatched specific anchor words (unanswerable out-of-domain queries).
    const sectionBonus = sectionHits >= 2 ? 0.10 : sectionHits === 1 ? 0.04 : 0;
    const unmatchedRatio = 1 - coverage;
    const unmatchedPenalty = uniqueQueryTerms.length >= 4 && unmatchedRatio > 0.65 ? (unmatchedRatio - 0.65) * 0.45 : 0;

    const rerankScore = Math.max(
      0,
      Math.min(1, 0.44 * lexicalScore + 0.34 * vectorScore + 0.22 * coverage + sectionBonus - unmatchedPenalty),
    );

    return {
      id: chunk.id,
      source_id: chunk.source_id,
      section: chunk.section,
      version: chunk.version,
      updated_at: chunk.updated_at,
      citation: `(${chunk.source_id}, ${chunk.section})`,
      lexical_score: Number(lexicalScore.toFixed(4)),
      vector_score: Number(vectorScore.toFixed(4)),
      rerank_score: Number(rerankScore.toFixed(4)),
      content: chunk.content,
    };
  });

  scored.sort((a, b) => b.rerank_score - a.rerank_score);
  const topScore = scored[0]?.rerank_score ?? 0;
  const passing = scored.filter((c) => c.rerank_score >= threshold).slice(0, topK);

  if (!passing.length) {
    return {
      status: "NO_VERIFIED_CONTEXT",
      kb_version: kb.version,
      confidence_gated: true,
      top_score: topScore,
      threshold,
      rbac_filtered_out: rbacFilteredOut,
      chunks: [],
      instruction:
        "NO_VERIFIED_CONTEXT: No verified Happy English Club handbook or policy chunk cleared the confidence threshold for this question. Do NOT guess or invent figures; state clearly what cannot be verified and offer escalation to 0975 679 889 (phone/Zalo) or the school office.",
    };
  }

  return {
    status: "VERIFIED_CONTEXT",
    kb_version: kb.version,
    confidence_gated: false,
    top_score: topScore,
    threshold,
    rbac_filtered_out: rbacFilteredOut,
    chunks: passing,
    instruction:
      "Ground your policy answer strictly in the verified chunks below and cite each policy source inline in plain text using its citation field, e.g. (hec-handbook-v1, Tuition & Lesson Fees).",
  };
}
