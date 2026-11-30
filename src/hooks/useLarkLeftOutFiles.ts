import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { readLeftOutFiles, type LeftOutRecording } from "@/lib/larkLeftOutFiles";

// recorder_lark_left_out_files is not in the generated types yet: called untyped.
// A missing function (migration not pasted) or any refused read means "nothing to show".
export const larkLeftOutKey = (sessionId: string) => ["lark-left-out-files", sessionId] as const;

export function useLarkLeftOutFiles(sessionId: string | null | undefined) {
  return useQuery<LeftOutRecording[]>({
    queryKey: larkLeftOutKey(sessionId ?? ""),
    enabled: !!sessionId,
    retry: false,
    staleTime: 30_000,
    queryFn: async () => {
      try {
        const { data, error } = await (supabase as any).rpc("recorder_lark_left_out_files", { p_session: sessionId });
        if (error) return [];
        return readLeftOutFiles(data);
      } catch {
        return [];
      }
    },
  });
}

export interface FileRef { recordingId: string; track: string; file: string }
export class LarkActionError extends Error {
  status: number | null;
  code: string | null;
  constructor(status: number | null, code: string | null) {
    super(code ?? "error");
    this.status = status;
    this.code = code;
  }
}

const codeOf = (msg: unknown): string | null => {
  const m = /LARK_FILE:\s*([a-z_]+)/.exec(String(msg ?? ""));
  return m ? m[1] : null;
};
const statusOfCode = (c: string | null): number | null =>
  c === "not_signed_in" ? 401 : c === "not_allowed" ? 403
    : c === "import_not_finished" || c === "audio_already_deleted" || c === "already_deleted" ? 409 : null;

export function useLarkUseFile(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (f: FileRef) => {
      const { error } = await (supabase as any).rpc("recorder_lark_file_decide", {
        p_recording: f.recordingId, p_track: f.track, p_file: f.file, p_decision: "use",
      });
      if (error) {
        const code = codeOf((error as any).message);
        throw new LarkActionError((error as any).code === "42501" ? 403 : statusOfCode(code), code);
      }
      return true;
    },
    onSettled: () => { void qc.invalidateQueries({ queryKey: larkLeftOutKey(sessionId) }); },
  });
}

export interface DeleteAnswer { deleted_chunks?: number; kept_chunks?: unknown }

export function useLarkDeleteFile(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (f: FileRef): Promise<DeleteAnswer> => {
      const { data, error } = await supabase.functions.invoke("recorder-lark-file-delete", {
        body: { recording_id: f.recordingId, track: f.track, file: f.file },
      });
      if (error) {
        const status: number | null = (error as any)?.context?.status ?? null;
        let code: string | null = null;
        try { const b = await (error as any).context?.json?.(); code = typeof b?.error === "string" ? b.error : null; } catch { /* no body */ }
        throw new LarkActionError(status, code);
      }
      if ((data as any)?.error) throw new LarkActionError(null, String((data as any).error));
      return (data ?? {}) as DeleteAnswer;
    },
    onSettled: () => { void qc.invalidateQueries({ queryKey: larkLeftOutKey(sessionId) }); },
  });
}

/** "Make the report again": the lesson monitor replaces the report with one made with the files as decided now.
 *  lesson_monitor_start_now (20261130190000) checks who may and refuses while the monitor is working on the lesson. */
export function useLarkRemakeReport(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (recordingId: string): Promise<unknown> => {
      const { data, error } = await (supabase as any).rpc("lesson_monitor_start_now", { p_recording: recordingId, p_replace_report: true });
      if (error) return { ok: false, reason: (error as any).code === "42501" ? "not_allowed" : "error" };
      return data;
    },
    onSettled: () => { void qc.invalidateQueries({ queryKey: larkLeftOutKey(sessionId) }); },
  });
}
