import { useState } from "react";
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

const VIEWS = [
  { value: "backup", label: "Export and import" },
  { value: "integrity", label: "Integrity scan" },
  { value: "logs", label: "Activity log" },
  { value: "users", label: "Student and parent logins" },
  { value: "account", label: "Admin accounts" },
  { value: "demo", label: "Demo access" },
];

/** What the chosen file holds, as a plain list: "3 families, 41 students". Read only. */
function describeImportFile(text: string): string[] | null {
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object") return null;
    const lines: string[] = [];
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(value)) lines.push(`${value.length} ${key.replace(/_/g, " ")}`);
    }
    return lines;
  } catch {
    return null;
  }
}

const DataTab = () => {
  const [loading, setLoading] = useState(false);
  const [dryRun, setDryRun] = useState(true);
  const [importResult, setImportResult] = useState<any>(null);
  const [integrityResult, setIntegrityResult] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [logQuery, setLogQuery] = useState("");
  const [logLimit, setLogLimit] = useState("100");
  const [logsLoaded, setLogsLoaded] = useState(false);
  const [logsFailed, setLogsFailed] = useState(false);
  const [pendingImport, setPendingImport] = useState<{ file: File; lines: string[] | null } | null>(null);
  const { toast } = useToast();

  const exportData = async () => {
    setLoading(true);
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
      setLoading(false);
    }
  };

  const importData = async (file: File) => {
    setLoading(true);
    setImportResult(null);
    try {
      const text = await file.text();
      const data = JSON.parse(text);

      // D4 step 3B (G-20): the box is sent WITH the request (it used to stay
      // in the browser, so a ticked "Dry run" still imported).
      const { data: result, error } = await supabase.functions.invoke('admin-data-import', {
        body: { ...data, dryRun },
      });

      if (error) throw error;

      setImportResult(result);
      toast({
        title: dryRun ? "Dry run complete" : "Import successful",
        description: dryRun ? "Review results below" : "Data imported successfully",
      });
    } catch (error: any) {
      toast({
        title: "Import failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // A real import changes records, so the file is read and described first and
  // the person confirms. A dry run only validates, so it goes straight through
  // exactly as before. The import call itself (importData) is unchanged.
  const chooseImportFile = async (file: File) => {
    if (dryRun) {
      importData(file);
      return;
    }
    let lines: string[] | null = null;
    try {
      lines = describeImportFile(await file.text());
    } catch {
      lines = null;
    }
    setPendingImport({ file, lines });
  };

  const runIntegrityScan = async () => {
    setLoading(true);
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
      setLoading(false);
    }
  };

  const fetchLogs = async () => {
    setLoading(true);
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
      setLoading(false);
    }
  };

  return (
    <Page variant="workspace">
      <PageHeader
        eyebrow="System"
        title="Data management"
        description="Download a copy of the school's data, restore from one, check it for broken links, and manage who can sign in."
      />

      <UnderlineTabs label="Data tools" items={VIEWS} defaultValue="backup">
        <UnderlineTabsContent value="backup" className="space-y-8">
          <Section
            divided={false}
            size="md"
            title="Export all data"
            description="Downloads one JSON file with the school's records. Nothing is changed."
          >
            <Button onClick={exportData} disabled={loading}>
              <Download className="mr-2 h-4 w-4" aria-hidden />
              {loading ? "Working..." : "Download JSON file"}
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
                  disabled={loading}
                />
              </div>

              {loading && !importResult ? (
                <p role="status" className="text-hec-small text-hec-ink-soft">Working...</p>
              ) : null}

              {importResult && (
                <div className="space-y-1.5">
                  <p className="text-hec-small font-medium text-hec-ink">
                    {dryRun ? "What the dry run found (nothing was changed)" : "What the server returned"}
                  </p>
                  <div className="rounded-hec-md bg-hec-sunken p-4">
                    <pre className="max-h-64 overflow-auto text-hec-caption text-hec-ink">
                      {JSON.stringify(importResult, null, 2)}
                    </pre>
                  </div>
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
              <Button onClick={runIntegrityScan} disabled={loading}>
                <Search className="mr-2 h-4 w-4" aria-hidden />
                {loading ? "Scanning..." : "Run scan"}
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
            title="Activity log (raw)"
            description={
              <>
                The same record of changes that the Activity tab shows, here as a raw list you filter by action.
                For reading who changed what, use{" "}
                <TextLink to="/admin?tab=activity">the Activity tab</TextLink>.
              </>
            }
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
                <Button onClick={fetchLogs} disabled={loading}>
                  <Search className="mr-2 h-4 w-4" aria-hidden />
                  {loading ? "Loading..." : "Load"}
                </Button>
              </div>

              {logsFailed ? (
                <ErrorState
                  title="The activity log could not be loaded"
                  body="Nothing was changed. Try again."
                  onRetry={fetchLogs}
                  retrying={loading}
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
                            <Td className="whitespace-nowrap tabular-nums">
                              {new Date(log.occurred_at).toLocaleString()}
                            </Td>
                            <Td className="font-medium">{log.action}</Td>
                            <Td>{log.entity}</Td>
                            <Td className="font-mono text-hec-caption">{log.entity_id?.slice(0, 8)}</Td>
                            <Td>
                              <details className="cursor-pointer">
                                <summary className="flex min-h-hec-target items-center rounded-hec-sm text-hec-caption text-hec-brass focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring">View</summary>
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
                          { label: "When", value: new Date(log.occurred_at).toLocaleString(), numeric: true },
                        ]}
                        actions={
                          <details className="w-full cursor-pointer">
                            <summary className="flex min-h-hec-target items-center text-hec-caption text-hec-brass">View details</summary>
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
            title="Admin accounts"
            description="Create and manage administrator accounts. Each administrator signs in with their own login."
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
        title={pendingImport ? `Import ${pendingImport.file.name}?` : "Import?"}
        description={
          pendingImport
            ? pendingImport.lines && pendingImport.lines.length > 0
              ? `This applies the file to the live data and cannot be undone from here. The file holds: ${pendingImport.lines.join(", ")}.`
              : "This applies the file to the live data and cannot be undone from here. The file's contents could not be counted before sending."
            : ""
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
