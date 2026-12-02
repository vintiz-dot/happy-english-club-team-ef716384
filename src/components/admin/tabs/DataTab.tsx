import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Download, Search } from "lucide-react";
import { AdminUsersManager } from "@/components/admin/AdminUsersManager";
import { UsersManager } from "@/components/admin/UsersManager";
import { StudentAccessManager } from "@/components/access/StudentAccessManager";
import { DemoAccessManager } from "@/components/admin/DemoAccessManager";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import {
  EmptyState,
  ErrorState,
  Page,
  PageHeader,
  RowItem,
  RowList,
  Section,
  Stat,
  StatRow,
  StatusBadge,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
  UnderlineTabs,
  UnderlineTabsContent,
  TextLink,
} from "@/components/aurelia";
import { dateTimeText } from "@/lib/schoolDateTime";

const VIEWS = [
  { value: "backup", label: "Export and import" },
  { value: "integrity", label: "Integrity scan" },
  { value: "users", label: "Sign-in accounts" },
  { value: "account", label: "Administrators" },
  { value: "logs", label: "Raw log" },
  { value: "demo", label: "Demo access" },
];
const VIEW_IDS = VIEWS.map((v) => v.value);
/** The first tab, which the address leaves out. */
const DEFAULT_VIEW = "backup";

/**
 * The tab shown, mirrored in the address as `?sub=<id>` beside `?tab=data` (C2, R5 Major R1): Reception's "Open
 * access cards" links straight to `?sub=users`, where Student access and recovery is. Written with replace; the
 * first tab leaves it out; an unknown value shows the first tab and is taken out of the address; every other
 * parameter is kept. A page that links `/admin?tab=data` opens exactly as before.
 */
function useDataView(): [string, (next: string) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get("sub");
  const view = raw !== null && VIEW_IDS.includes(raw) ? raw : DEFAULT_VIEW;
  const unknown = raw !== null && !VIEW_IDS.includes(raw);
  useEffect(() => {
    if (!unknown) return;
    const next = new URLSearchParams(params);
    next.delete("sub");
    setParams(next, { replace: true });
  }, [unknown, params, setParams]);
  const setView = useCallback(
    (next: string) => {
      const copy = new URLSearchParams(params);
      if (next === DEFAULT_VIEW) copy.delete("sub");
      else copy.set("sub", next);
      setParams(copy, { replace: true });
    },
    [params, setParams],
  );
  return [view, setView];
}

/**
 * The tables admin-data-import writes, copied from that function
 * (`supabase/functions/admin-data-import/index.ts`, `IMPORTABLE`). The server
 * reads only `body.tables`, writes only these, and skips every other table in
 * the file. This list only DESCRIBES the file before the person confirms; it
 * decides nothing (the server's own list does). Keep it the same as the
 * function's.
 */
const SERVER_IMPORTS = ["families", "students", "teachers", "classes", "bank_info"];

interface ImportFileSummary {
  /** Tables the server will write, with their row counts, in the server's order. */
  imported: { table: string; rows: number }[];
  /** Tables in the file that the server skips, with their row counts. */
  skipped: { table: string; rows: number }[];
}

type ImportFileReading =
  | { ok: true; summary: ImportFileSummary }
  | { ok: false; problem: string };

const tableName = (key: string) => key.replace(/_/g, " ");
const rowsWord = (n: number) => `${n} ${n === 1 ? "record" : "records"}`;

/**
 * What the chosen file holds, read the way the import function reads it: the
 * rows sit under a `tables` key (the app's own export is
 * `{ exported_at, tables: { families: [...], ... } }`). Read only.
 */
function readImportFile(text: string): ImportFileReading {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, problem: "The file is not valid JSON, so it cannot be read." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, problem: "The file does not hold a backup: it is not a JSON object." };
  }
  const tables = (parsed as Record<string, unknown>).tables;
  if (!tables || typeof tables !== "object" || Array.isArray(tables)) {
    return {
      ok: false,
      problem:
        "The file has no \"tables\" part, which is where the app's own export keeps its records. The server would import nothing from it.",
    };
  }
  const imported: { table: string; rows: number }[] = [];
  const skipped: { table: string; rows: number }[] = [];
  for (const [key, value] of Object.entries(tables as Record<string, unknown>)) {
    if (!Array.isArray(value) || value.some((row) => !row || typeof row !== "object" || Array.isArray(row))) {
      return {
        ok: false,
        problem: `The "${tableName(key)}" part is not a list of records, so the server would refuse the whole file.`,
      };
    }
    if (!SERVER_IMPORTS.includes(key)) skipped.push({ table: key, rows: value.length });
  }
  for (const key of SERVER_IMPORTS) {
    const value = (tables as Record<string, unknown>)[key];
    if (Array.isArray(value)) imported.push({ table: key, rows: value.length });
  }
  if (imported.length === 0) {
    return {
      ok: false,
      problem:
        "The file holds none of the tables the server imports (families, students, teachers, classes, bank details), so nothing would be imported.",
    };
  }
  return { ok: true, summary: { imported, skipped } };
}

/** One readable line per table from the server's answer. Only what the answer says. */
function describeServerAnswer(result: any, wasDryRun: boolean): string[] {
  const lines: string[] = [];
  if (!result || typeof result !== "object") return lines;
  if (wasDryRun) {
    const counts = result.counts && typeof result.counts === "object" ? result.counts : {};
    const notImported = result.not_imported && typeof result.not_imported === "object" ? result.not_imported : {};
    for (const [table, n] of Object.entries(counts as Record<string, unknown>)) {
      if (table in notImported) continue;
      lines.push(`${tableName(table)}: ${rowsWord(Number(n))} would be imported`);
    }
    for (const [table, n] of Object.entries(notImported as Record<string, unknown>)) {
      lines.push(`${tableName(table)}: ${rowsWord(Number(n))} in the file, not imported`);
    }
    return lines;
  }
  const results = result.results && typeof result.results === "object" ? result.results : {};
  for (const [table, r] of Object.entries(results as Record<string, any>)) {
    if (r && typeof r === "object" && "error" in r) lines.push(`${tableName(table)}: not imported, the server said "${String(r.error)}"`);
    else if (r && typeof r === "object" && "imported" in r) lines.push(`${tableName(table)}: ${rowsWord(Number(r.imported))} imported`);
    else if (r && typeof r === "object" && "skipped" in r) lines.push(`${tableName(table)}: ${rowsWord(Number(r.rows))} in the file, not imported`);
  }
  return lines;
}

/**
 * How a REAL run went, read from the server's answer only. The function answers
 * `ok: true` even when a table's upsert failed: that table then carries
 * `{ error }` (`admin-data-import/index.ts`, `results[table]`). So the run is
 * judged table by table: every imported table written -> "all"; some written,
 * some failed -> "partial"; nothing written -> "none".
 */
type RealRunOutcome = "all" | "partial" | "none";

interface RealRunReading {
  outcome: RealRunOutcome;
  written: string[];
  failed: { table: string; error: string }[];
}

function readRealRun(result: any): RealRunReading {
  const written: string[] = [];
  const failed: { table: string; error: string }[] = [];
  const results = result && typeof result === "object" && result.results && typeof result.results === "object" ? result.results : {};
  for (const [table, r] of Object.entries(results as Record<string, any>)) {
    if (r && typeof r === "object" && "error" in r) failed.push({ table, error: String(r.error) });
    else if (r && typeof r === "object" && "imported" in r) written.push(table);
  }
  const outcome: RealRunOutcome =
    written.length > 0 && failed.length === 0 ? "all" : written.length > 0 ? "partial" : "none";
  return { outcome, written, failed };
}

const DataTab = () => {
  const [view, setView] = useDataView();
  // One busy flag per tool, so a scan does not relabel the export button or lock the import.
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [logsLoading, setLogsLoading] = useState(false);
  const [dryRun, setDryRun] = useState(true);
  /** The server's answer AND whether the run that produced it was a dry run (never the box's state now). */
  const [importResult, setImportResult] = useState<{ result: any; dryRun: boolean; fileName: string } | null>(null);
  /** A file that could not be understood: said plainly, and no import is offered. */
  const [importProblem, setImportProblem] = useState<{ fileName: string; problem: string } | null>(null);
  const [integrityResult, setIntegrityResult] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [logQuery, setLogQuery] = useState("");
  const [logLimit, setLogLimit] = useState("100");
  const [logsLoaded, setLogsLoaded] = useState(false);
  const [logsFailed, setLogsFailed] = useState(false);
  const [pendingImport, setPendingImport] = useState<{ file: File; summary: ImportFileSummary } | null>(null);
  const { toast } = useToast();

  const exportData = async () => {
    setExporting(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-data-export');

      if (error) throw error;

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `happy-english-export-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast({
        title: "Export successful",
        description: `All data exported successfully`,
      });
    } catch (error: any) {
      toast({
        title: "Export failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  };

  const importData = async (file: File) => {
    // The mode of THIS run, kept with its answer: the box may be changed later.
    const runWasDry = dryRun;
    setImporting(true);
    setImportResult(null);
    setImportProblem(null);
    try {
      const text = await file.text();
      const data = JSON.parse(text);

      // D4 step 3B (G-20): the box is sent WITH the request (it used to stay
      // in the browser, so a ticked "Dry run" still imported).
      const { data: result, error } = await supabase.functions.invoke('admin-data-import', {
        body: { ...data, dryRun },
      });

      if (error) throw error;

      setImportResult({ result, dryRun: runWasDry, fileName: file.name });
      if (runWasDry) {
        toast({ title: "Dry run complete", description: "Review results below" });
      } else {
        // Judged from the answer, table by table: the server says ok even when a table failed.
        const run = readRealRun(result);
        if (run.outcome === "all") {
          toast({ title: "Import successful", description: "Every table in the file that the server imports was written." });
        } else if (run.outcome === "partial") {
          toast({
            title: "Imported with problems",
            description: `${run.failed.length} ${run.failed.length === 1 ? "table was" : "tables were"} not written: ${run.failed
              .map((f) => tableName(f.table))
              .join(", ")}. The reasons are on the page.`,
            variant: "destructive",
          });
        } else {
          toast({
            title: "Import failed",
            description: "No table was written. The reasons are on the page.",
            variant: "destructive",
          });
        }
      }
    } catch (error: any) {
      toast({
        title: "Import failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setImporting(false);
    }
  };

  // The file is read and described first, for a dry run and a real run alike:
  // a file that cannot be understood is said to be so, the same way in both
  // modes, and nothing is sent. Then a dry run goes straight through (it only
  // validates), and a real import, which changes records, asks to confirm.
  // The import call itself (importData) is unchanged.
  const chooseImportFile = async (file: File) => {
    setImportProblem(null);
    let reading: ImportFileReading;
    try {
      reading = readImportFile(await file.text());
    } catch {
      reading = { ok: false, problem: "The file could not be opened in this browser." };
    }
    if (reading.ok === false) {
      setImportResult(null);
      setImportProblem({ fileName: file.name, problem: reading.problem });
      return;
    }
    if (dryRun) {
      importData(file);
      return;
    }
    setPendingImport({ file, summary: reading.summary });
  };

  const runIntegrityScan = async () => {
    setScanning(true);
    setIntegrityResult(null);
    try {
      const { data, error } = await supabase.functions.invoke('admin-integrity-scan');

      if (error) throw error;

      setIntegrityResult(data);
      toast({
        title: "Integrity scan complete",
        description: `Found ${Object.values(data.summary).reduce((a: any, b: any) => a + b, 0)} issues`,
      });
    } catch (error: any) {
      toast({
        title: "Scan failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setScanning(false);
    }
  };

  const fetchLogs = async () => {
    setLogsLoading(true);
    setLogsFailed(false);
    try {
      const { data, error } = await supabase.functions.invoke('admin-activity-logs', {
        body: { q: logQuery, limit: parseInt(logLimit) }
      });

      if (error) throw error;

      setLogs(data.logs || []);
      setLogsLoaded(true);
      toast({
        title: "Logs loaded",
        description: `${data.logs?.length || 0} log entries retrieved`,
      });
    } catch (error: any) {
      setLogsFailed(true);
      toast({
        title: "Failed to load logs",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLogsLoading(false);
    }
  };

  return (
    <Page variant="workspace">
      <PageHeader
        eyebrow="System"
        title="Data management"
        description="Download a copy of the school's data, restore from one, check it for broken links, and manage who can sign in."
      />

      <UnderlineTabs label="Data tools" items={VIEWS} value={view} onValueChange={setView}>
        <UnderlineTabsContent value="backup" className="space-y-8">
          <Section
            divided={false}
            size="md"
            title="Export all data"
            description="Downloads one JSON file with the school's records. Nothing is changed."
          >
            <Button onClick={exportData} disabled={exporting}>
              <Download className="mr-2 h-4 w-4" aria-hidden />
              {exporting ? "Preparing the file..." : "Download JSON file"}
            </Button>
          </Section>

          <Section
            size="md"
            title="Import data"
            description="Restores families, students, teachers, classes and bank details from a JSON file. Enrolments, lessons, attendance and discounts are not imported: they decide bills and pay, so they are entered from their own screens. A class's fee is not imported either."
          >
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <Checkbox
                  id="dryRun"
                  checked={dryRun}
                  onCheckedChange={(checked) => setDryRun(checked === true)}
                  className="mt-0.5"
                />
                <div className="space-y-1">
                  <Label htmlFor="dryRun">Dry run (validate only, do not apply)</Label>
                  <p className="text-hec-caption text-hec-ink-soft">
                    {dryRun
                      ? "On: choosing a file checks it and shows what would happen. No record is changed."
                      : "Off: choosing a file will ask you to confirm, then changes records."}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="import-file">JSON file to import</Label>
                <Input
                  id="import-file"
                  type="file"
                  accept=".json"
                  onChange={(e) => {
                    const input = e.target;
                    const file = input.files?.[0];
                    if (file) chooseImportFile(file);
                    input.value = "";
                  }}
                  disabled={importing}
                />
              </div>

              {importing && !importResult ? (
                <p role="status" className="text-hec-small text-hec-ink-soft">
                  {dryRun ? "Checking the file..." : "Importing..."}
                </p>
              ) : null}

              {importProblem && (
                <ErrorState
                  title={`${importProblem.fileName} was not imported`}
                  body={`${importProblem.problem} Nothing was sent and no record was changed.`}
                />
              )}

              {importResult && (
                <div className="space-y-2">
                  {/* Titled from the run that produced it, never from the box now;
                      a real run is judged table by table from the server's answer. */}
                  {(() => {
                    if (importResult.dryRun) {
                      return (
                        <p role="status" className="text-hec-small font-medium text-hec-ink">
                          {`Dry run of ${importResult.fileName}: what it found. Nothing was changed.`}
                        </p>
                      );
                    }
                    const run = readRealRun(importResult.result);
                    if (run.outcome === "all") {
                      return (
                        <p role="status" className="text-hec-small font-medium text-hec-ink">
                          {`Import of ${importResult.fileName}: every table was written.`}
                        </p>
                      );
                    }
                    if (run.outcome === "partial") {
                      return (
                        <div
                          role="alert"
                          className="space-y-2 rounded-hec-lg border border-hec-warn/30 bg-hec-warn-tint p-4"
                        >
                          <StatusBadge tone="warn">Imported with problems</StatusBadge>
                          <p className="text-hec-small font-medium text-hec-ink">
                            {`Import of ${importResult.fileName}: ${run.written.length} ${
                              run.written.length === 1 ? "table was" : "tables were"
                            } written, ${run.failed.length} ${run.failed.length === 1 ? "was" : "were"} not.`}
                          </p>
                          <ul className="list-disc space-y-1 pl-5 text-hec-small text-hec-ink">
                            {run.failed.map((f) => (
                              <li key={f.table} className="break-words">
                                {`${tableName(f.table)}: not written, the server said "${f.error}"`}
                              </li>
                            ))}
                          </ul>
                          <p className="text-hec-small text-hec-ink-soft">
                            The tables that were written stay written. Fix the file for the tables above and import them again.
                          </p>
                        </div>
                      );
                    }
                    return (
                      <ErrorState
                        title={`Import of ${importResult.fileName} failed: no table was written`}
                        body={
                          run.failed.length > 0 ? (
                            <ul className="list-disc space-y-1 pl-5">
                              {run.failed.map((f) => (
                                <li key={f.table} className="break-words">
                                  {`${tableName(f.table)}: the server said "${f.error}"`}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            "The server's answer names no table it wrote. Its full answer is below."
                          )
                        }
                      />
                    );
                  })()}
                  {(() => {
                    const lines = describeServerAnswer(importResult.result, importResult.dryRun);
                    return lines.length > 0 ? (
                      <ul className="list-disc space-y-1 pl-5 text-hec-small text-hec-ink">
                        {lines.map((line) => (
                          <li key={line} className="break-words">{line}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-hec-small text-hec-ink-soft">
                        The server's answer lists no tables. Its full answer is below.
                      </p>
                    );
                  })()}
                  <details className="rounded-hec-md bg-hec-sunken p-4">
                    <summary className="flex min-h-hec-target cursor-pointer items-center rounded-hec-sm text-hec-caption text-hec-brass focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring">
                      The server's full answer
                    </summary>
                    <pre className="mt-2 max-h-64 overflow-auto text-hec-caption text-hec-ink">
                      {JSON.stringify(importResult.result, null, 2)}
                    </pre>
                  </details>
                </div>
              )}
            </div>
          </Section>
        </UnderlineTabsContent>

        <UnderlineTabsContent value="integrity" >
          <Section
            divided={false}
            size="md"
            title="Data integrity scan"
            description="Looks for orphaned records and inconsistencies and lists them. It only reads: nothing is repaired or changed."
          >
            <div className="space-y-6">
              <Button onClick={runIntegrityScan} disabled={scanning}>
                <Search className="mr-2 h-4 w-4" aria-hidden />
                {scanning ? "Scanning..." : "Run scan"}
              </Button>

              {integrityResult && (
                <div className="space-y-6">
                  <StatRow columns={4}>
                    {Object.entries(integrityResult.summary).map(([key, count]: [string, any]) => (
                      <Stat
                        key={key}
                        label={key.replace(/_/g, ' ')}
                        value={count}
                        hint={count > 0 ? "Issues found" : "None found"}
                      />
                    ))}
                  </StatRow>

                  <div className="rounded-hec-md bg-hec-sunken p-4">
                    <p className="mb-2 font-medium text-hec-ink">Detailed issues</p>
                    <pre className="max-h-96 overflow-auto text-hec-caption text-hec-ink">
                      {JSON.stringify(integrityResult.issues, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </Section>
        </UnderlineTabsContent>

        <UnderlineTabsContent value="logs" >
          <Section
            divided={false}
            size="md"
            title="Raw activity log"
            description="The same record of changes the Activity page shows, here as raw entries you filter by action. It only reads. To see who changed what, in words, open the Activity page."
            action={<TextLink to="/admin?tab=activity">Open the Activity page</TextLink>}
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-0 flex-1 basis-48 space-y-1.5">
                  <Label htmlFor="log-query">Filter by action</Label>
                  <Input
                    id="log-query"
                    placeholder="Filter by action..."
                    value={logQuery}
                    onChange={(e) => setLogQuery(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="log-limit">How many entries</Label>
                  <Select value={logLimit} onValueChange={setLogLimit}>
                    <SelectTrigger id="log-limit" className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="50">50</SelectItem>
                      <SelectItem value="100">100</SelectItem>
                      <SelectItem value="200">200</SelectItem>
                      <SelectItem value="500">500</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button onClick={fetchLogs} disabled={logsLoading}>
                  <Search className="mr-2 h-4 w-4" aria-hidden />
                  {logsLoading ? "Loading..." : "Load"}
                </Button>
              </div>

              {logsFailed ? (
                <ErrorState
                  title="The activity log could not be loaded"
                  body="Nothing was changed. Try again."
                  onRetry={fetchLogs}
                  retrying={logsLoading}
                />
              ) : !logsLoaded ? (
                <EmptyState
                  kind="none"
                  compact
                  title="Nothing loaded yet"
                  body="Choose how many entries you want and press Load."
                />
              ) : logs.length === 0 ? (
                <EmptyState
                  kind="filtered"
                  compact
                  title="No log entries match"
                  body="Try a different action filter."
                />
              ) : (
                <>
                  <p className="text-hec-small text-hec-ink-soft" aria-live="polite">
                    {logs.length} entries
                  </p>
                  <div className="hidden max-h-[600px] overflow-auto sm:block">
                    <Table caption="Recent system activity">
                      <Thead>
                        <tr>
                          <Th>Timestamp</Th>
                          <Th>Action</Th>
                          <Th>Entity</Th>
                          <Th>Entity ID</Th>
                          <Th>Details</Th>
                        </tr>
                      </Thead>
                      <Tbody>
                        {logs.map((log) => (
                          <Tr key={log.id}>
                            {/* C9 (R12-ADMIN Minor D1): the school's way, on Hanoi's clock ("2 Dec 2026, 07:27:34"),
                                not the device's ("12/2/2026, 7:27:34 AM" read as 12 February on a Vietnamese machine).
                                Seconds kept: they order entries made in the same minute. */}
                            <Td className="whitespace-nowrap tabular-nums">
                              {dateTimeText(log.occurred_at, { seconds: true })}
                            </Td>
                            <Td className="font-medium">{log.action}</Td>
                            <Td>{log.entity}</Td>
                            <Td className="font-mono text-hec-caption">{log.entity_id?.slice(0, 8)}</Td>
                            <Td>
                              <details className="cursor-pointer">
                                {/* C9 (D1): the word on the row's line (it sat in the middle of its 44 px target, 12 px
                                    below the other cells' text); the target reaches up into the cell's padding.
                                    C10 (R13-ADMIN Minor D3): its name says which change it opens ("View the change:
                                    update enrollment, 2 Dec 2026, 07:27:34"); every row's was "View". */}
                                <summary className="-mt-3 flex min-h-hec-target items-start rounded-hec-sm pt-3 text-hec-caption text-hec-brass focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring">
                                  View
                                  <span className="sr-only">
                                    {` the change: ${log.action} ${log.entity}, ${dateTimeText(log.occurred_at, { seconds: true })}`}
                                  </span>
                                </summary>
                                <pre className="mt-2 rounded-hec-sm bg-hec-sunken p-2 text-hec-caption text-hec-ink">
                                  {JSON.stringify(log.diff, null, 2)}
                                </pre>
                              </details>
                            </Td>
                          </Tr>
                        ))}
                      </Tbody>
                    </Table>
                  </div>
                  <RowList className="sm:hidden">
                    {logs.map((log) => (
                      <RowItem
                        key={log.id}
                        title={log.action}
                        description={`${log.entity} ${log.entity_id?.slice(0, 8) ?? ""}`}
                        fields={[
                          // C7 (R10-ADMIN P6, the same risk): a date and time is long, so it is not a one-line
                          // `numeric` field (which may run out of its half of the row); it wraps at its spaces.
                          { label: "When", value: <span className="tabular-nums">{dateTimeText(log.occurred_at, { seconds: true })}</span> },
                        ]}
                        actions={
                          <details className="w-full cursor-pointer">
                            {/* C10 (D3): named for its row, and the focus ring the table's View has. */}
                            <summary className="flex min-h-hec-target items-center rounded-hec-sm text-hec-caption text-hec-brass focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring">
                              View details
                              <span className="sr-only">
                                {` of the change: ${log.action} ${log.entity}, ${dateTimeText(log.occurred_at, { seconds: true })}`}
                              </span>
                            </summary>
                            <pre className="mt-2 overflow-auto rounded-hec-sm bg-hec-sunken p-2 text-hec-caption text-hec-ink">
                              {JSON.stringify(log.diff, null, 2)}
                            </pre>
                          </details>
                        }
                      />
                    ))}
                  </RowList>
                </>
              )}
            </div>
          </Section>
        </UnderlineTabsContent>

        <UnderlineTabsContent value="users" className="space-y-8">
          {/* Front-desk recovery first: it is the thing staff reach for with
              a parent standing in front of them. */}
          <StudentAccessManager />
          <UsersManager />
        </UnderlineTabsContent>

        <UnderlineTabsContent value="account" >
          <Section
            divided={false}
            size="md"
            title="Administrators"
            description="Only the logins that may open the admin area, money and other accounts included: promote, revoke or create one. Every login, whatever its role, is under Sign-in accounts."
          >
            <AdminUsersManager />
          </Section>
        </UnderlineTabsContent>

        <UnderlineTabsContent value="demo" >
          <DemoAccessManager />
        </UnderlineTabsContent>
      </UnderlineTabs>

      <ConfirmDestructiveDialog
        open={pendingImport !== null}
        onOpenChange={(next) => {
          if (!next) setPendingImport(null);
        }}
        title={pendingImport ? `Import ${pendingImport.file.name} into the live data?` : "Import into the live data?"}
        description={
          pendingImport ? (
            <>
              <span className="block">
                Records with the same id are overwritten. This cannot be undone from here.
              </span>
              <span className="mt-3 block font-medium text-hec-ink">Will be written</span>
              {pendingImport.summary.imported.map((t) => (
                <span key={t.table} className="block tabular-nums">
                  {tableName(t.table)}: {rowsWord(t.rows)}
                </span>
              ))}
              {pendingImport.summary.imported.some((t) => t.table === "classes") ? (
                <span className="mt-1 block">A class's fee is left as it is: the server drops it from imported classes.</span>
              ) : null}
              {pendingImport.summary.skipped.length > 0 ? (
                <>
                  <span className="mt-3 block font-medium text-hec-ink">In the file, not imported</span>
                  <span className="block break-words tabular-nums">
                    {pendingImport.summary.skipped.map((t) => `${tableName(t.table)} (${rowsWord(t.rows)})`).join(", ")}
                  </span>
                  <span className="mt-1 block">
                    The server imports only families, students, teachers, classes and bank details. Everything else, such as enrolments, lessons and attendance, which decide bills and pay, is entered from its own screen.
                  </span>
                </>
              ) : null}
            </>
          ) : (
            ""
          )
        }
        keepLabel="Keep data as it is"
        actionLabel="Import into live data"
        busyLabel="Importing..."
        onConfirm={() => {
          const file = pendingImport?.file;
          setPendingImport(null);
          if (file) return importData(file);
        }}
      />
    </Page>
  );
};

export default DataTab;
