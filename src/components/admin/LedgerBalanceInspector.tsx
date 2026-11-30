import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";
import { toast } from "sonner";
import { FileText, Undo2 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { formatVND } from "@/lib/money";
import { ErrorState, SkeletonRows } from "@/components/aurelia";

interface Student {
  id: string;
  full_name: string;
}

interface LedgerAccount {
  id: string;
  code: string;
}

interface LedgerEntry {
  id: string;
  tx_id: string;
  tx_key?: string;
  debit: number;
  credit: number;
  memo: string;
  occurred_at: string;
  month: string;
  payment_id?: string;
}

interface Contribution {
  tx_id: string;
  amount: number;
  occurred_at: string;
  month: string;
  memo: string;
  student_id: string;
  student_name: string;
}

export function LedgerBalanceInspector() {
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudent, setSelectedStudent] = useState("");
  const [accounts, setAccounts] = useState<LedgerAccount[]>([]);
  const [selectedAccount, setSelectedAccount] = useState("");
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [balance, setBalance] = useState(0);
  const [loading, setLoading] = useState(false);
  const [reversingPayment, setReversingPayment] = useState<string | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [contributions, setContributions] = useState<Contribution[]>([]);
  // Display only: the ledger line the reverse dialog was opened from (to
  // name its date and amount), and whether delete-payment is still running.
  const [reversingEntry, setReversingEntry] = useState<LedgerEntry | null>(null);
  const [reversing, setReversing] = useState(false);
  // Why the last reversal did not go through, shown inside the dialog. Display only.
  const [reverseError, setReverseError] = useState<{ lead: string; detail?: string } | null>(null);
  // Each read's own failure (C1): a read that failed is said with Retry, never
  // shown as an empty list or a balance of 0. Display only; the reads are unchanged.
  const [studentsError, setStudentsError] = useState<string | null>(null);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [entriesError, setEntriesError] = useState<string | null>(null);
  const [contributionsError, setContributionsError] = useState<string | null>(null);
  const [contributionsRead, setContributionsRead] = useState(false);

  useEffect(() => {
    loadStudents();
    loadContributions();
  }, []);

  // Whose answer is on screen (C2, QA Minor 6). Picking A then B quickly used
  // to let A's slower answer fill B's account list, and then list A's ledger,
  // with Reverse live on A's payments, under B's name. Every answer is now
  // kept only if it is still for the student and account selected, and the
  // accounts, entries and Reverse are drawn only once they were read for them.
  // Display state only: the reads are the same selects.
  const currentStudent = useRef(selectedStudent);
  currentStudent.current = selectedStudent;
  const currentAccount = useRef(selectedAccount);
  currentAccount.current = selectedAccount;
  const [accountsFor, setAccountsFor] = useState("");
  const [entriesFor, setEntriesFor] = useState("");

  useEffect(() => {
    // A new student starts with no account chosen (C1): the last student's
    // accounts, entries and balance never sit under the new name, nor can one
    // of their payments be reversed from it. Display state only.
    setAccounts([]);
    setAccountsFor("");
    setSelectedAccount("");
    setEntries([]);
    setEntriesFor("");
    setLoading(false);
    setEntriesError(null);
    setAccountsError(null);
    if (selectedStudent) {
      loadAccounts();
    }
  }, [selectedStudent]);

  useEffect(() => {
    if (selectedAccount) {
      loadEntries();
    }
  }, [selectedAccount]);

  const loadStudents = async () => {
    const { data, error } = await supabase
      .from("students")
      .select("id, full_name")
      .eq("is_active", true)
      .order("full_name");
    setStudentsError(error ? error.message || "The students could not be read" : null);

    if (data) setStudents(data);
  };

  const loadAccounts = async () => {
    const forStudent = selectedStudent;
    const { data, error } = await supabase
      .from("ledger_accounts")
      .select("*")
      .eq("student_id", forStudent);
    // A late answer for a student no longer selected is dropped (C2).
    if (currentStudent.current !== forStudent) return;
    setAccountsError(error ? error.message || "The ledger accounts could not be read" : null);

    if (data) {
      setAccounts(data);
      setAccountsFor(forStudent);
    }
  };

  const loadEntries = async () => {
    const forAccount = selectedAccount;
    setLoading(true);
    try {
      const { data: ledgerData, error: ledgerError } = await supabase
        .from("ledger_entries")
        .select("*")
        .eq("account_id", forAccount)
        .order("occurred_at", { ascending: false })
        .limit(50);
      // A late answer for an account no longer selected is dropped (C2).
      if (currentAccount.current !== forAccount) return;
      setEntriesError(ledgerError ? ledgerError.message || "The ledger entries could not be read" : null);

      if (ledgerData) {
        // Extract payment IDs from tx_key (format: "payment-{uuid}" or similar)
        const enrichedEntries = ledgerData.map(entry => {
          let paymentId: string | undefined;
          if (entry.tx_key?.includes('payment-')) {
            const match = entry.tx_key.match(/payment-([a-f0-9-]{36})/);
            if (match) paymentId = match[1];
          }
          return {
            ...entry,
            payment_id: paymentId
          };
        });
        
        setEntries(enrichedEntries);
        const bal = enrichedEntries.reduce((sum, e) => sum + e.debit - e.credit, 0);
        setBalance(bal);
        setEntriesFor(forAccount);
      }
    } catch (error: any) {
      if (currentAccount.current !== forAccount) return;
      toast.error(error.message);
      setEntriesError(error?.message || "The ledger entries could not be read");
    } finally {
      // Only the read for the account on screen ends its loading state.
      if (currentAccount.current === forAccount) setLoading(false);
    }
  };

  const loadContributions = async () => {
    try {
      const { data, error } = await supabase
        .from("ledger_entries")
        .select(`
          tx_id,
          debit,
          credit,
          occurred_at,
          month,
          memo,
          tx_key,
          ledger_accounts!inner(
            student_id,
            students!inner(full_name)
          )
        `)
        .like("tx_key", "%contribution%")
        .order("occurred_at", { ascending: false });
      setContributionsError(error ? error.message || "The contributions could not be read" : null);
      setContributionsRead(true);

      if (data) {
        // Group by tx_id and get unique contributions
        const contributionMap = new Map<string, Contribution>();
        data.forEach((entry: any) => {
          if (!contributionMap.has(entry.tx_id)) {
            contributionMap.set(entry.tx_id, {
              tx_id: entry.tx_id,
              amount: entry.credit || entry.debit,
              occurred_at: entry.occurred_at,
              month: entry.month,
              memo: entry.memo,
              student_id: entry.ledger_accounts.student_id,
              student_name: entry.ledger_accounts.students.full_name
            });
          }
        });
        setContributions(Array.from(contributionMap.values()));
      }
    } catch (error: any) {
      toast.error(error.message);
      setContributionsError(error?.message || "The contributions could not be read");
      setContributionsRead(true);
    }
  };

  const handleReversePayment = async (paymentId: string) => {
    // Display only: the failure is also said inside the dialog (R1 m3, DS s.14).
    setReverseError(null);
    if (!deleteReason.trim()) {
      toast.error("Please provide a reason for reversing this payment");
      setReverseError({ lead: "Write a reason for this reversal." });
      return;
    }

    try {
      const { error } = await supabase.functions.invoke("delete-payment", {
        body: { paymentId, deleteReason }
      });

      // The function's own sentence, not "non-2xx status code".
        if (error) throw new Error(await functionErrorMessage(error));

      toast.success("Payment reversed successfully");
      setReversingPayment(null);
      setDeleteReason("");
      loadEntries();
    } catch (error: any) {
      toast.error(error.message);
      setReverseError({ lead: "It did not work.", detail: error?.message });
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Voluntary contributions (no longer offered)
          </CardTitle>
          <CardDescription>
            History only: contributions recorded before they were removed. They stay in the ledger as they are.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {contributionsError ? (
            <ErrorState
              title="The contributions could not be loaded"
              body={`No contribution is listed until they load, so this does not mean there are none. Nothing was changed. ${contributionsError}`}
              onRetry={() => { void loadContributions(); }}
            />
          ) : !contributionsRead ? (
            <SkeletonRows rows={3} label="Loading the contributions" />
          ) : (
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Month</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Memo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contributions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-hec-ink-soft">
                      No contributions found
                    </TableCell>
                  </TableRow>
                ) : (
                  contributions.map((contribution) => (
                    <TableRow key={contribution.tx_id}>
                      <TableCell>{new Date(contribution.occurred_at).toLocaleDateString()}</TableCell>
                      <TableCell>{contribution.student_name}</TableCell>
                      <TableCell>{contribution.month}</TableCell>
                      <TableCell className="text-right">
                        {formatVND(contribution.amount)}
                      </TableCell>
                      <TableCell className="text-sm text-hec-ink-soft">
                        {contribution.memo || "—"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Ledger Balance Inspector
          </CardTitle>
          <CardDescription>
            View ledger entries and account balances
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
        {studentsError && (
          <ErrorState
            title="The students could not be loaded"
            body={`The list of students is empty until they load. Nothing was changed. ${studentsError}`}
            onRetry={() => { void loadStudents(); }}
          />
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="ledger-student">Student</Label>
            <Select value={selectedStudent} onValueChange={setSelectedStudent}>
              <SelectTrigger id="ledger-student">
                <SelectValue placeholder="Select student" />
              </SelectTrigger>
              <SelectContent>
                {students.map((student) => (
                  <SelectItem key={student.id} value={student.id}>
                    {student.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="ledger-account">Account</Label>
            {/* Offered only once this student's own accounts are read (C2). */}
            <Select
              value={selectedAccount}
              onValueChange={setSelectedAccount}
              disabled={!selectedStudent || accountsFor !== selectedStudent}
            >
              <SelectTrigger id="ledger-account">
                <SelectValue
                  placeholder={
                    selectedStudent && accountsFor !== selectedStudent && !accountsError
                      ? "Reading this student's accounts…"
                      : "Select account"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {(accountsFor === selectedStudent ? accounts : []).map((account) => (
                  <SelectItem key={account.id} value={account.id}>
                    {account.code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {selectedStudent && accountsError && (
          <ErrorState
            title="This student's ledger accounts could not be loaded"
            body={`No account is listed until they load. Nothing was changed. ${accountsError}`}
            onRetry={() => { void loadAccounts(); }}
          />
        )}

        {/* The entries could not be read: no balance and no table, which would be the last account's or 0. */}
        {selectedAccount && entriesError && !loading && (
          <ErrorState
            title="The ledger entries could not be loaded"
            body={`No balance is shown rather than a zero. Nothing was changed. ${entriesError}`}
            onRetry={() => { void loadEntries(); }}
          />
        )}
        {selectedAccount && loading && (
          <SkeletonRows rows={4} figure label="Loading the ledger entries" />
        )}

        {/* Drawn only for the entries read for this account of this student (C2): Reverse is never live on another's. */}
        {selectedAccount && accountsFor === selectedStudent && entriesFor === selectedAccount && !accountsError && !entriesError && !loading && (
          <>
            {/* Ink, not a coloured badge: a sign on a ledger balance is not "overdue" or "paid". */}
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-hec-md border border-hec-line bg-hec-sunken p-4">
              <span className="min-w-0 font-semibold text-hec-ink">
                Balance of the last {entries.length} entries shown (debits less credits)
              </span>
              <span className="shrink-0 whitespace-nowrap text-hec-h3 font-semibold tabular-nums text-hec-ink">
                {formatVND(balance)}
              </span>
            </div>

            <div className="border rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Month</TableHead>
                    <TableHead className="text-right">Debit</TableHead>
                    <TableHead className="text-right">Credit</TableHead>
                    <TableHead>Memo</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-hec-ink-soft">
                        No entries found
                      </TableCell>
                    </TableRow>
                  ) : (
                    entries.map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell>{new Date(entry.occurred_at).toLocaleDateString()}</TableCell>
                        <TableCell>{entry.month}</TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums">
                          {entry.debit > 0 ? formatVND(entry.debit) : "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums">
                          {entry.credit > 0 ? formatVND(entry.credit) : "—"}
                        </TableCell>
                        <TableCell className="text-hec-small text-hec-ink-soft">
                          {entry.memo || "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          {entry.payment_id && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => { setReverseError(null); setReversingEntry(entry); setReversingPayment(entry.payment_id!); }}
                              aria-label={`Reverse the payment of ${formatVND(entry.debit > 0 ? entry.debit : entry.credit)} from ${new Date(entry.occurred_at).toLocaleDateString()}`}
                            >
                              <Undo2 className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Stays open until delete-payment answers (a plain Button, not an
                AlertDialogAction, which closed it on click). The handler closes
                it on success, as before; a failure keeps it open with the toast. */}
            <AlertDialog
              open={!!reversingPayment}
              onOpenChange={(open) => { if (!open && !reversing) { setReversingPayment(null); setReversingEntry(null); } }}
            >
              <AlertDialogContent className="grid-cols-[minmax(0,1fr)]">
                <AlertDialogHeader>
                  <AlertDialogTitle className="break-words">
                    {reversingEntry
                      ? `Reverse the payment of ${formatVND(reversingEntry.debit > 0 ? reversingEntry.debit : reversingEntry.credit)} from ${new Date(reversingEntry.occurred_at).toLocaleDateString()}?`
                      : "Reverse this payment?"}
                  </AlertDialogTitle>
                  <AlertDialogDescription className="break-words">
                    {students.find((s) => s.id === selectedStudent)?.full_name ?? "This student"}
                    {reversingEntry?.month ? `, ${reversingEntry.month}` : ""}
                    {reversingEntry?.memo ? ` · ${reversingEntry.memo}` : ""}.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-ink">
                  <p className="font-medium text-hec-danger">What will change</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    <li>The payment is reversed with all its ledger entries, and comes off the bill it was put on.</li>
                    <li>The bill's paid / partial / unpaid label is worked out again.</li>
                    <li>If the bill now holds less than this payment, delete-payment refuses and nothing changes.</li>
                  </ul>
                </div>
                <div className="space-y-2 py-2">
                  <Label htmlFor="ledger-reverse-reason">Reason for reversal (required)</Label>
                  <Textarea
                    id="ledger-reverse-reason"
                    value={deleteReason}
                    onChange={(e) => setDeleteReason(e.target.value)}
                    placeholder="Explain why this payment is being reversed..."
                    rows={3}
                    className="text-hec-body"
                    aria-describedby="ledger-reverse-reason-help"
                  />
                  <p id="ledger-reverse-reason-help" className="text-hec-caption text-hec-ink-soft">
                    The reverse button stays off until a reason is written.
                  </p>
                </div>
                {reverseError && !reversing && (
                  <div role="alert" className="break-words rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small">
                    <p className="font-medium text-hec-danger">{reverseError.lead}</p>
                    {reverseError.detail ? <p className="mt-1 text-hec-ink-soft">{reverseError.detail}</p> : null}
                  </div>
                )}
                <AlertDialogFooter className="sm:flex-wrap">
                  <AlertDialogCancel autoFocus disabled={reversing} onClick={() => setDeleteReason("")}>
                    Keep the payment
                  </AlertDialogCancel>
                  <Button
                    variant="destructive"
                    className="w-full sm:w-auto"
                    onClick={async () => {
                      if (!reversingPayment) return;
                      setReversing(true);
                      try {
                        await handleReversePayment(reversingPayment);
                      } finally {
                        setReversing(false);
                      }
                    }}
                    disabled={!deleteReason.trim() || reversing}
                  >
                    {reversing ? "Reversing..." : "Reverse the payment"}
                  </Button>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        )}
      </CardContent>
    </Card>
    </div>
  );
}
