// The shape of one preview screen added by Project Aurelia's QA thread (preview/visual-ux/screens/*.ts).
export type Role = "student" | "family" | "teacher" | "admin" | "none";

/** What a screen's fixture hands the fake client. Every field is optional; fixtures.ts merges it. */
export interface DbPart {
  tables?: Record<string, any[]>;
  rpcs?: Record<string, (args: any) => any>;
  functions?: Record<string, (body: any) => any>;
  /** Tables (or "rpc:name" / "fn:name") that fail under &state=error. Default ["*"]: every read but the plumbing. */
  errorOn?: string[];
  /** Tables that come back empty under &state=empty. Default ["*"]. */
  emptyOn?: string[];
  /** Names left alone by "*" (the signed-in person's own record, say): they answer in every state. */
  keep?: string[];
  /** Names ("table", "rpc:name", "fn:name") that are never answered, whatever the state (a paused read). */
  pause?: string[];
  /** Names that always fail (a read that is offline on its own). */
  fail?: string[];
  /** student_points_summary rows by student id. */
  points?: Record<string, any>;
  /** get_student_homeworks' answer. */
  homeworkRpc?: { homeworks: any[]; submissions: any[] };
}

export interface ScreenDef {
  role: Role;
  /** The real path the page is mounted at. */
  path: string;
  /** Query parameters the page reads, added to the URL when the preview link does not give them. */
  query?: Record<string, string>;
  /** The signed-in person's name (the shell greets them by it). */
  name?: string;
  /** Rewrites the query before the page reads it (a preview word mapped to the page's own value). */
  fixQuery?: (q: URLSearchParams) => void;
  /**
   * For a page whose tabs are not in its URL (Radix Tabs with a defaultValue): the preview parameter whose value
   * names the tab to open. main.tsx presses that tab once it is on screen, as a person would.
   */
  pressTab?: string;
  build: () => DbPart;
}
