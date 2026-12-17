/**
 * Admin > Announcements > Pre-Class Check & 2h Reminders:
 * Quick per-student check before class:
 *   1. Did the child do their homework? (Done / Partial / Not done — auto-pre-checked if submitted in app)
 *   2. Do we need parent help? (Toggle + optional short 1-line note)
 *   3. Automatic 2-hour pre-class Zalo Bot reminder switch (OFF by default until enabled)
 *      + "Test to my Zalo" + "Send reminders for this class now".
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCircle2, CircleDot, Clock, MessageSquare, Send, TestTube2, X, type LucideIcon } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  FOCUS,
  NAME,
  RowList,
  SkeletonRows,
  StatusBadge,
  Surface,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import {
  buildPreclassReminderPreview,
  shortClock,
  type PreclassHomeworkStatus,
} from "@/lib/zaloParentMessages";
import { toast } from "sonner";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

interface PreclassStudent {
  student_id: string;
  full_name: string;
  homework_status: PreclassHomeworkStatus;
  auto_submitted_hw: boolean;
  needs_parent_help: boolean;
  parent_help_note: string;
  zalo_chats: number;
  send_state: string | null;
  sent_at: string | null;
  send_error: string | null;
}

interface PreclassSession {
  session_id: string;
  class_id: string;
  class_name: string;
  date: string;
  start_time: string;
  end_time: string;
  students: PreclassStudent[];
}

async function invokeZaloBot(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("zalo-bot", { body });
  if (error) {
    let msg = error.message;
    try {
      const parsed = await (error as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.();
      if (parsed?.error) msg = parsed.error;
    } catch { /* ignore */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(String(data.error));
  return data;
}

const HW_OPTIONS: Array<{
  value: PreclassHomeworkStatus;
  label: string;
  icon: LucideIcon;
  activeClass: string;
}> = [
  {
    value: "done",
    label: "Done",
    icon: Check,
    activeClass: "border-hec-leaf/40 bg-hec-leaf-tint font-semibold text-hec-leaf shadow-hec-1",
  },
  {
    value: "partial",
    label: "Partial",
    icon: CircleDot,
    activeClass: "border-hec-warn/40 bg-hec-warn-tint font-semibold text-hec-warn shadow-hec-1",
  },
  {
    value: "not_done",
    label: "Not done",
    icon: X,
    activeClass: "border-hec-danger/40 bg-hec-danger-tint font-semibold text-hec-danger shadow-hec-1",
  },
];

function zaloStatusBadge(st: PreclassStudent) {
  if (st.send_state === "sent") return <StatusBadge tone="success">Sent</StatusBadge>;
  if (st.send_state === "failed") return <StatusBadge tone="danger">Failed</StatusBadge>;
  if (st.zalo_chats > 0) return <StatusBadge tone="neutral" icon={Send}>Ready ({st.zalo_chats})</StatusBadge>;
  return <StatusBadge tone="neutral">No Zalo yet</StatusBadge>;
}

export function PreClassHomeworkPanel() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [previewStudentId, setPreviewStudentId] = useState<string>("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingSetting, setSavingSetting] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const preview = useQuery({
    queryKey: ["zalo-preclass-preview"],
    queryFn: () =>
      invokeZaloBot({ action: "preclass_preview" }) as Promise<{
        ok: boolean;
        settings: { enabled: boolean; hours_before: number };
        sessions: PreclassSession[];
      }>,
    staleTime: 15_000,
    retry: false,
  });

  const sessions = preview.data?.sessions ?? [];
  const settings = preview.data?.settings ?? { enabled: false, hours_before: 2 };

  useEffect(() => {
    if (!selectedSessionId && sessions.length > 0) {
      setSelectedSessionId(sessions[0].session_id);
    }
  }, [sessions, selectedSessionId]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.session_id === selectedSessionId) ?? sessions[0] ?? null,
    [sessions, selectedSessionId],
  );

  const previewKid = useMemo(() => {
    if (!activeSession?.students.length) return null;
    return activeSession.students.find((k) => k.student_id === previewStudentId) ?? activeSession.students[0];
  }, [activeSession, previewStudentId]);

  const sampleText = useMemo(() => {
    if (!activeSession || !previewKid) {
      return buildPreclassReminderPreview({
        studentName: "An",
        className: "Venus",
        startTime: "17:30",
        hoursBefore: settings.hours_before,
        homeworkStatus: "not_done",
        needsParentHelp: true,
        parentHelpNote: "Nhờ ba mẹ nhắc con ôn 5 từ vựng bài Unit 4 trước giờ học.",
      });
    }
    const note = noteDrafts[`${activeSession.session_id}:${previewKid.student_id}`] ?? previewKid.parent_help_note;
    return buildPreclassReminderPreview({
      studentName: previewKid.full_name,
      className: activeSession.class_name,
      startTime: activeSession.start_time,
      hoursBefore: settings.hours_before,
      homeworkStatus: previewKid.homework_status,
      needsParentHelp: previewKid.needs_parent_help,
      parentHelpNote: note,
    });
  }, [activeSession, previewKid, settings.hours_before, noteDrafts]);

  const saveCheck = async (
    sessionId: string,
    student: PreclassStudent,
    patch: { homework_status?: PreclassHomeworkStatus; needs_parent_help?: boolean; parent_help_note?: string },
  ) => {
    setSavingId(student.student_id);
    try {
      const nextStatus = patch.homework_status ?? student.homework_status;
      const nextHelp = patch.needs_parent_help ?? student.needs_parent_help;
      const nextNote = (patch.parent_help_note ?? student.parent_help_note ?? "").trim().slice(0, 300);
      const { error } = await db.from("preclass_homework_checks").upsert(
        {
          session_id: sessionId,
          student_id: student.student_id,
          homework_status: nextStatus,
          needs_parent_help: nextHelp,
          parent_help_note: nextNote || null,
          checked_by: user?.id ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "session_id,student_id" },
      );
      if (error) throw error;
      void qc.invalidateQueries({ queryKey: ["zalo-preclass-preview"] });
    } catch (e) {
      toast.error(`Could not save check: ${(e as Error).message}`);
    } finally {
      setSavingId(null);
    }
  };

  const updateSettings = async (enabled: boolean, hoursBefore: number) => {
    setSavingSetting(true);
    try {
      const { error } = await db.rpc("zalo_preclass_settings_set", {
        p_enabled: enabled,
        p_hours_before: hoursBefore,
      });
      if (error) throw error;
      toast.success(
        enabled
          ? `Automatic reminder enabled (${hoursBefore}h before each class).`
          : "Automatic pre-class reminders turned off.",
      );
      void qc.invalidateQueries({ queryKey: ["zalo-preclass-preview"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSavingSetting(false);
    }
  };

  const sendTest = async () => {
    setSendingTest(true);
    try {
      await invokeZaloBot({
        action: "preclass_send_now",
        test_only: true,
        hours_before: settings.hours_before,
        sample_student: previewKid?.full_name || "An",
        sample_class: activeSession?.class_name || "Venus",
        sample_time: activeSession?.start_time || "17:30",
        sample_homework: previewKid?.homework_status || "not_done",
        sample_help: previewKid ? previewKid.needs_parent_help : true,
        sample_note: previewKid
          ? (noteDrafts[`${activeSession?.session_id}:${previewKid.student_id}`] ?? previewKid.parent_help_note)
          : "Nhờ ba mẹ nhắc con mang đầy đủ sách vở nhé.",
      });
      toast.success("Sample pre-class reminder sent to your own Zalo.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSendingTest(false);
    }
  };

  const sendSessionNow = async () => {
    if (!activeSession) return;
    const res = await invokeZaloBot({
      action: "preclass_send_now",
      session_id: activeSession.session_id,
      test_only: false,
    });
    toast.success(`Pre-class reminders sent: ${res.sent ?? 0} delivered, ${res.failed ?? 0} failed.`);
    void qc.invalidateQueries({ queryKey: ["zalo-preclass-preview"] });
  };

  const connectedInSession = activeSession
    ? activeSession.students.filter((s) => s.zalo_chats > 0 && s.send_state !== "sent").length
    : 0;

  const renderHomeworkPicker = (sessionId: string, st: PreclassStudent, fullWidth = false) => (
    <div
      role="radiogroup"
      aria-label={`${st.full_name} homework status`}
      className={cn(
        "grid grid-cols-3 gap-1 rounded-hec-md border border-hec-line bg-hec-sunken p-1",
        fullWidth ? "w-full" : "inline-grid",
      )}
      onClick={(e) => e.stopPropagation()}
    >
      {HW_OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const selected = st.homework_status === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={savingId === st.student_id}
            className={cn(
              "inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-hec-sm border px-2.5 text-hec-caption transition-colors duration-hec-1 ease-hec disabled:cursor-not-allowed disabled:opacity-50",
              FOCUS,
              selected
                ? opt.activeClass
                : "border-transparent bg-transparent font-medium text-hec-ink-soft hover:bg-hec-raised hover:text-hec-ink",
            )}
            onClick={(e) => {
              e.stopPropagation();
              setPreviewStudentId(st.student_id);
              if (!selected) {
                void saveCheck(sessionId, st, { homework_status: opt.value });
              }
            }}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={selected ? 2.5 : 2} aria-hidden />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );

  const renderHelpSwitch = (sessionId: string, st: PreclassStudent) => (
    <label
      className="inline-flex min-h-hec-target cursor-pointer items-center gap-2.5 whitespace-nowrap text-hec-small"
      onClick={(e) => e.stopPropagation()}
    >
      <Switch
        aria-label={`Need parent help for ${st.full_name}`}
        checked={st.needs_parent_help}
        disabled={savingId === st.student_id}
        onCheckedChange={(v) => {
          setPreviewStudentId(st.student_id);
          void saveCheck(sessionId, st, { needs_parent_help: v });
        }}
      />
      <span className={st.needs_parent_help ? "font-semibold text-hec-warn" : "text-hec-ink-soft"}>
        {st.needs_parent_help ? "Yes" : "No"}
      </span>
    </label>
  );

  const renderNoteInput = (sessionId: string, st: PreclassStudent) => {
    const draftKey = `${sessionId}:${st.student_id}`;
    const noteVal = noteDrafts[draftKey] ?? st.parent_help_note ?? "";
    return (
      <Input
        aria-label={`Short note for ${st.full_name}'s parent`}
        value={noteVal}
        maxLength={240}
        placeholder={st.needs_parent_help ? "e.g. Review Unit 4 spelling" : "Optional note..."}
        className="text-hec-small"
        onClick={(e) => e.stopPropagation()}
        onFocus={() => setPreviewStudentId(st.student_id)}
        onChange={(e) => {
          setPreviewStudentId(st.student_id);
          setNoteDrafts((d) => ({ ...d, [draftKey]: e.target.value }));
        }}
        onBlur={() => {
          if (noteVal.trim() !== (st.parent_help_note ?? "").trim()) {
            void saveCheck(sessionId, st, { parent_help_note: noteVal });
          }
        }}
      />
    );
  };

  return (
    <div className="space-y-6" data-preclass-homework-panel>
      {/* Automatic 2-hour reminder bar */}
      <Surface tone="plain" className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Clock className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
            <h2 className="font-display text-hec-h2 font-medium text-hec-ink">Automatic pre-class Zalo reminder</h2>
            <StatusBadge tone={settings.enabled ? "success" : "neutral"}>
              {settings.enabled ? `On (${settings.hours_before}h before class)` : "Off (manual only)"}
            </StatusBadge>
          </div>
          <p className="text-hec-small text-hec-ink-soft">
            Sends each connected parent a warm note before class reminding their child to bring all learning materials and homework, plus your quick homework and parent-help check below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2.5">
            <Label htmlFor="preclass-hours" className="whitespace-nowrap text-hec-small text-hec-ink">
              Send before class
            </Label>
            <Select
              value={String(settings.hours_before)}
              disabled={savingSetting}
              onValueChange={(v) => void updateSettings(settings.enabled, Number(v))}
            >
              <SelectTrigger id="preclass-hours" className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 hour</SelectItem>
                <SelectItem value="2">2 hours</SelectItem>
                <SelectItem value="3">3 hours</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <label htmlFor="preclass-auto" className="inline-flex min-h-hec-target cursor-pointer items-center gap-2.5">
            <Switch
              id="preclass-auto"
              checked={settings.enabled}
              disabled={savingSetting}
              onCheckedChange={(v) => void updateSettings(v, settings.hours_before)}
            />
            <span className="text-hec-small font-medium text-hec-ink">Auto-send</span>
          </label>
        </div>
      </Surface>

      {/* Upcoming class picker & quick homework check */}
      <Surface tone="plain" className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h3 className="font-display text-hec-h2 font-medium text-hec-ink">
              Pre-class homework &amp; parent help quick check
            </h3>
            <p className="text-hec-small text-hec-ink-soft">
              Tap whether each student finished homework and whether you need a little parent help before class.
            </p>
          </div>

          {sessions.length > 0 ? (
            <Select value={activeSession?.session_id ?? ""} onValueChange={setSelectedSessionId}>
              <SelectTrigger aria-label="Choose upcoming class" className="w-full sm:w-72">
                <SelectValue placeholder="Choose class" />
              </SelectTrigger>
              <SelectContent>
                {sessions.map((s) => (
                  <SelectItem key={s.session_id} value={s.session_id}>
                    {s.class_name} · {s.date} at {shortClock(s.start_time)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>

        {preview.isLoading ? (
          <SkeletonRows rows={4} label="Loading upcoming classes" />
        ) : preview.isError ? (
          <ErrorState
            title="Could not load upcoming classes"
            body={(preview.error as Error).message}
            onRetry={() => void preview.refetch()}
          />
        ) : !activeSession ? (
          <EmptyState
            kind="none"
            title="No upcoming scheduled classes"
            body="Scheduled classes over the next 7 days appear here automatically so you can check homework and notify parents before lessons begin."
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden lg:block">
              <Table caption={`Pre-class homework check for ${activeSession.class_name}`}>
                <Thead sticky={false}>
                  <tr>
                    <Th>Student</Th>
                    <Th>Homework check</Th>
                    <Th>Need parent help?</Th>
                    <Th>Short note for parent (optional)</Th>
                    <Th className="text-right">Zalo reminder</Th>
                  </tr>
                </Thead>
                <Tbody>
                  {activeSession.students.map((st) => {
                    const isPreviewed = previewKid?.student_id === st.student_id;
                    return (
                      <Tr
                        key={st.student_id}
                        interactive
                        className={cn(isPreviewed && "bg-hec-paper/75")}
                        onClick={() => setPreviewStudentId(st.student_id)}
                      >
                        <Td className="align-middle">
                          <p className={cn(NAME, "font-medium text-hec-ink")}>{st.full_name}</p>
                          {st.auto_submitted_hw ? (
                            <p className="mt-0.5 inline-flex items-center gap-1 text-hec-caption text-hec-leaf">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                              App homework submitted
                            </p>
                          ) : null}
                        </Td>
                        <Td className="align-middle whitespace-nowrap">
                          {renderHomeworkPicker(activeSession.session_id, st)}
                        </Td>
                        <Td className="align-middle whitespace-nowrap">
                          {renderHelpSwitch(activeSession.session_id, st)}
                        </Td>
                        <Td className="min-w-[220px] align-middle">
                          {renderNoteInput(activeSession.session_id, st)}
                        </Td>
                        <Td className="align-middle text-right whitespace-nowrap">
                          {zaloStatusBadge(st)}
                        </Td>
                      </Tr>
                    );
                  })}
                </Tbody>
              </Table>
            </div>

            {/* Phone & tablet stacked cards (no horizontal scroll) */}
            <RowList className="lg:hidden">
              {activeSession.students.map((st) => {
                const isPreviewed = previewKid?.student_id === st.student_id;
                return (
                  <li
                    key={st.student_id}
                    className={cn(
                      "space-y-3 px-4 py-4 first:rounded-t-hec-lg last:rounded-b-hec-lg",
                      isPreviewed && "bg-hec-paper/75",
                    )}
                    onClick={() => setPreviewStudentId(st.student_id)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className={cn(NAME, "text-hec-body font-medium text-hec-ink")}>{st.full_name}</p>
                        {st.auto_submitted_hw ? (
                          <p className="mt-0.5 inline-flex items-center gap-1 text-hec-caption text-hec-leaf">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                            App homework submitted
                          </p>
                        ) : null}
                      </div>
                      <div className="shrink-0">{zaloStatusBadge(st)}</div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-hec-caption font-medium text-hec-ink-soft">Homework check</p>
                      {renderHomeworkPicker(activeSession.session_id, st, true)}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-hec-caption font-medium text-hec-ink-soft">Need parent help?</span>
                      {renderHelpSwitch(activeSession.session_id, st)}
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-hec-caption font-medium text-hec-ink-soft">Short note for parent (optional)</p>
                      {renderNoteInput(activeSession.session_id, st)}
                    </div>
                  </li>
                );
              })}
            </RowList>

            {/* Full-width live preview + aligned send footer */}
            <div className="space-y-3 rounded-hec-lg border border-hec-line bg-hec-sunken p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-hec-small font-medium text-hec-ink">
                  <MessageSquare className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
                  <span>Message preview{previewKid ? ` for ${previewKid.full_name}` : ""}</span>
                </p>
                <span className="text-hec-caption text-hec-ink-soft">
                  {connectedInSession > 0
                    ? `${connectedInSession} connected parent${connectedInSession === 1 ? "" : "s"} ready`
                    : "No connected parent Zalo chats for this class yet"}
                </span>
              </div>

              <div className="whitespace-pre-wrap rounded-hec-md border border-hec-line bg-hec-surface p-3.5 text-hec-small leading-relaxed text-hec-ink">
                {sampleText}
              </div>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-hec-caption text-hec-ink-soft">
                  Select any student row above to preview their personalised reminder.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full sm:w-auto"
                    disabled={sendingTest}
                    onClick={() => void sendTest()}
                  >
                    <TestTube2 className="h-4 w-4" aria-hidden />
                    {sendingTest ? "Sending test..." : "Test to my Zalo"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="w-full sm:w-auto"
                    disabled={connectedInSession === 0}
                    onClick={() => setConfirmSend(true)}
                  >
                    <Send className="h-4 w-4" aria-hidden />
                    Send reminders ({connectedInSession})
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}
      </Surface>

      <ConfirmDestructiveDialog
        open={confirmSend}
        onOpenChange={setConfirmSend}
        title={`Send pre-class reminders for ${activeSession?.class_name ?? "this class"}?`}
        description={`This immediately sends the pre-class Zalo reminder (materials, homework status, and any parent-help note) to ${connectedInSession} connected student family/families who have not received one for this lesson yet.`}
        keepLabel="Keep unsent"
        actionLabel="Send reminders now"
        busyLabel="Sending..."
        tone="confirm"
        onConfirm={sendSessionNow}
      />
    </div>
  );
}
