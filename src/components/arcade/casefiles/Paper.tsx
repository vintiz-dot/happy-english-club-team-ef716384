/**
 * Case Files: a piece of evidence as the detectives see it. `EvidenceDoc` is the whole thing to read (a letter, a
 * log, a bill, a picture with its caption, what a witness said, a note); `EvidenceCard` is its small card on the
 * board, face up once found and sealed before. Nothing here knows the rules.
 */
import type { Evidence } from "@/lib/arcade/casefiles/types";
import { Art, KindIcon } from "./Art";

export const KIND_NAME: Record<Evidence["kind"], string> = { letter: "Letter", log: "Record", bill: "Bill", photo: "Photo", map: "Plan", witness: "Witness", note: "Note" };

/** Every word on a piece of evidence, for the voice. */
export function docText(e: Evidence): string {
  const out: string[] = [];
  if (e.kind === "witness" && e.from) out.push(`${e.from} says:`);
  for (const [a, b] of e.rows ?? []) if (b && b !== "—") out.push(`${a}. ${b}`);
  for (const l of e.lines ?? []) out.push(l);
  if (e.caption) out.push(e.caption);
  return out.join(" ");
}

export function EvidenceDoc({ e, gist, still }: { e: Evidence; gist?: boolean; still?: boolean }) {
  const lines = (e.lines ?? []).filter(Boolean);
  const rows = (e.rows ?? []).filter(([, b]) => !!b);
  const long = docText(e).length > 170;
  return (
    <div className="cf-doc" data-kind={e.kind} data-long={long ? "true" : "false"} data-still={still ? "true" : "false"}>
      <div className="cf-doc-head">
        <span className="cf-doc-icon"><KindIcon kind={e.kind} /></span>
        <b>{e.title}</b>
      </div>
      {e.art && <div className="cf-art"><Art id={e.art} /></div>}
      {e.kind === "letter" && (e.to || e.from) && <div className="cf-doc-to">{e.to ? `To ${e.to}` : ""}</div>}
      {e.kind !== "letter" && e.kind !== "photo" && e.kind !== "map" && e.from && <div className="cf-doc-to">{e.from}</div>}
      {e.kind === "photo" && e.from && <div className="cf-doc-to">From {e.from}</div>}
      {rows.length > 0 && (
        <table className="cf-rows"><tbody>{rows.map(([a, b], i) => <tr key={i}><th>{a}</th><td>{b}</td></tr>)}</tbody></table>
      )}
      {lines.length > 0 && (
        <div className={`cf-lines ${e.kind === "letter" || e.kind === "note" ? "mg-type" : ""}`}>
          {lines.map((l, i) => <p key={i}>{e.kind === "witness" ? `“${l}”` : l}</p>)}
        </div>
      )}
      {e.caption && <div className="cf-caption">{e.caption}</div>}
      {e.kind === "letter" && e.from && <div className="cf-sign">{e.from}</div>}
      {gist && <div className="cf-gist"><small>What it tells us</small>{e.gist}{e.focus ? <i className="mg-focus">{e.focus}</i> : null}</div>}
    </div>
  );
}

export function EvidenceCard({ e, sealed, n, fresh, picked, order, onClick, disabled }: { e: Evidence; sealed?: boolean; n?: number; fresh?: boolean; picked?: boolean; order?: number; onClick?: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="cf-ev" data-sealed={sealed ? "true" : "false"} data-fresh={fresh ? "true" : "false"} data-picked={picked ? "true" : "false"} data-kind={e.kind} data-ev={e.id}
      onClick={onClick} disabled={disabled} aria-label={sealed ? `Sealed: ${e.title}` : e.title}>
      {n != null && <b className="cf-n hb-d">{n}</b>}
      {order != null && <b className="cf-order hb-d">{order}</b>}
      <span className="cf-ev-pic">
        {sealed
          ? <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="11" width="38" height="27" rx="3" fill="#3b2c5a" stroke="#d8a94a" strokeWidth="2.500" /><path d="M5 13l19 14 19-14" fill="none" stroke="#d8a94a" strokeWidth="2.500" /><circle cx="24" cy="27" r="7" fill="#b3241b" stroke="#ff8a7a" strokeWidth="1.500" /><text x="24" y="31" textAnchor="middle" fontSize="10" fontWeight="900" fill="#ffe1d8" fontFamily="sans-serif">?</text></svg>
          : e.art ? <Art id={e.art} /> : <KindIcon kind={e.kind} />}
      </span>
      <span className="cf-ev-title">{e.title}</span>
      <small>{sealed ? "sealed" : KIND_NAME[e.kind]}</small>
    </button>
  );
}
