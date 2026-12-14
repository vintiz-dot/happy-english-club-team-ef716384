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
import { CheckCircle2, Clock, HelpCircle, Send, TestTube2 } from "lucide-react";
import { StatusBadge, Surface } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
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

const HW_OPTIONS: Array<{ value: PreclassHomeworkStatus; label: string }> = [
  { value: "done", label: "Done" },
  { value: "partial", label: "Partial" },
  { value: "not_done", label: "Not done" },
];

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

  return (
    <div className="space-y-6" data-preclass-homework-panel>
      {/* Automatic 2-hour reminder bar */}
      <Surface tone="raised" className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Clock className="h-4 w-4 text-hec-ink" aria-hidden />
            <h2 className="font-display text-hec-h3 font-medium">Automatic pre-class Zalo reminder</h2>
            <StatusBadge tone={settings.enabled ? "success" : "neutral"}>
              {settings.enabled ? `On (${settings.hours_before}h before class)` : "Off (manual only)"}
            </StatusBadge>
          </div>
          <p className="text-hec-small text-hec-ink-soft">
            Sends each connected parent a warm note before class reminding their child to bring all learning materials and homework, plus your quick homework and parent-help check below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Label htmlFor="preclass-hours" className="text-hec-small">Send before class</Label>
            <Select
              value={String(settings.hours_before)}
              disabled={savingSetting}
              onValueChange={(v) => void updateSettings(settings.enabled, Number(v))}
            >
              <SelectTrigger id="preclass-hours" className="w-28 h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 hour</SelectItem>
                <SelectItem value="2">2 hours</SelectItem>
                <SelectItem value="3">3 hours</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id="preclass-auto"
              checked={settings.enabled}
              disabled={savingSetting}
              onCheckedChange={(v) => void updateSettings(v, settings.hours_before)}
            />
            <Label htmlFor="preclass-auto" className="text-hec-small font-medium">Auto-send</Label>
          </div>
        </div>
      </Surface>

      {/* Upcoming class picker & quick homework check */}
      <Surface tone="raised" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-hec-h3 font-medium">Pre-class homework &amp; parent help quick check</h3>
            <p className="text-hec-caption text-hec-ink-soft">
              Tap whether each student finished homework and whether you need a little parent help before class.
            </p>
          </div>

          {sessions.length > 0 ? (
            <Select value={activeSession?.session_id ?? ""} onValueChange={setSelectedSessionId}>
              <SelectTrigger aria-label="Choose upcoming class" className="w-64">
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
          <p className="text-hec-small text-hec-ink-soft">Loading today's and tomorrow's classes…</p>
        ) : preview.isError ? (
          <p className="text-hec-small text-hec-danger">
            Could not load upcoming classes yet ({(preview.error as Error).message}).
          </p>
        ) : !activeSession ? (
          <p className="rounded-hec-md border border-hec-line bg-hec-sunken px-4 py-6 text-center text-hec-small text-hec-ink-soft">
            No scheduled classes found for today or tomorrow.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-hec-md border border-hec-line">
              <table className="w-full border-collapse text-left text-hec-small">
                <thead>
                  <tr className="border-b border-hec-line bg-hec-sunken text-hec-caption text-hec-ink-soft">
                    <th className="px-3.5 py-2.5 font-medium">Student</th>
                    <th className="px-3.5 py-2.5 font-medium">Homework check</th>
                    <th className="px-3.5 py-2.5 font-medium">Need parent help?</th>
                    <th className="px-3.5 py-2.5 font-medium">Short note for parent (optional)</th>
                    <th className="px-3.5 py-2.5 font-medium text-right">Zalo reminder</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hec-line">
                  {activeSession.students.map((st) => {
                    const draftKey = `${activeSession.session_id}:${st.student_id}`;
                    const noteVal = noteDrafts[draftKey] ?? st.parent_help_note ?? "";
                    return (
                      <tr
                        key={st.student_id}
                        className="hover:bg-hec-sunken/50"
                        onClick={() => setPreviewStudentId(st.student_id)}
                      >
                        <td className="px-3.5 py-2.5">
                          <p className="font-medium text-hec-ink">{st.full_name}</p>
                          {st.auto_submitted_hw ? (
                            <p className="inline-flex items-center gap-1 text-hec-caption text-hec-leaf">
                              <CheckCircle2 className="h-3 w-3" aria-hidden />App homework submitted
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {HW_OPTIONS.map((opt) => (
                              <Button
                                key={opt.value}
                                type="button"
                                size="sm"
                                variant={st.homework_status === opt.value ? "default" : "outline"}
                                disabled={savingId === st.student_id}
                                className="h-7 px-2.5 text-xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void saveCheck(activeSession.session_id, st, { homework_status: opt.value });
                                }}
                              >
                                {opt.label}
                              </Button>
                            ))}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <label
                            className="inline-flex cursor-pointer items-center gap-2 text-hec-caption"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Switch
                              checked={st.needs_parent_help}
                              disabled={savingId === st.student_id}
                              onCheckedChange={(v) =>
                                void saveCheck(activeSession.session_id, st, { needs_parent_help: v })
                              }
                            />
                            <span className={st.needs_parent_help ? "font-medium text-hec-warn" : "text-hec-ink-soft"}>
                              {st.needs_parent_help ? "Yes" : "No"}
                            </span>
                          </label>
                        </td>
                        <td className="px-3.5 py-2.5 min-w-[200px]" onClick={(e) => e.stopPropagation()}>
                          <Input
                            value={noteVal}
                            maxLength={240}
                            placeholder={st.needs_parent_help ? "e.g. Review Unit 4 spelling" : "Optional note…"}
                            className="h-8 text-hec-caption"
                            onChange={(e) =>
                              setNoteDrafts((d) => ({ ...d, [draftKey]: e.target.value }))
                            }
                            onBlur={() => {
                              if (noteVal.trim() !== (st.parent_help_note ?? "").trim()) {
                                void saveCheck(activeSession.session_id, st, { parent_help_note: noteVal });
                              }
                            }}
                          />
                        </td>
                        <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                          {st.send_state === "sent" ? (
                            <StatusBadge tone="success">Sent</StatusBadge>
                          ) : st.send_state === "failed" ? (
                            <StatusBadge tone="danger">Failed</StatusBadge>
                          ) : st.zalo_chats > 0 ? (
                            <StatusBadge tone="brass">Ready ({st.zalo_chats})</StatusBadge>
                          ) : (
                            <StatusBadge tone="neutral">No Zalo yet</StatusBadge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Live preview + manual send buttons */}
            <div className="grid gap-4 pt-2 lg:grid-cols-[1.2fr_auto] lg:items-end">
              <div className="space-y-1.5">
                <p className="flex items-center gap-1.5 text-hec-caption font-medium text-hec-ink-soft">
                  <HelpCircle className="h-3.5 w-3.5" aria-hidden />
                  Message preview{previewKid ? ` for ${previewKid.full_name}` : ""}
                </p>
                <div className="whitespace-pre-wrap rounded-hec-md border border-hec-line bg-hec-sunken p-3.5 text-hec-caption leading-relaxed text-hec-ink">
                  {sampleText}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={sendingTest}
                  onClick={() => void sendTest()}
                >
                  <TestTube2 className="h-4 w-4" aria-hidden />
                  {sendingTest ? "Sending test…" : "Test to my Zalo"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={connectedInSession === 0}
                  onClick={() => setConfirmSend(true)}
                >
                  <Send className="h-4 w-4" aria-hidden />
                  Send reminders ({connectedInSession})…
                </Button>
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
        keepLabel="Cancel"
        actionLabel="Send reminders now"
        busyLabel="Sending…"
        tone="confirm"
        onConfirm={sendSessionNow}
      />
    </div>
  );
}
