import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

/**
 * Class nicknames (owner, 9 Dec 2026): a teacher adds the names a child answers to in class ("Little Baby",
 * "Sushi"). The app remembers them to recognise the child (voice points, lesson transcripts, work feedback),
 * and never replaces the official name the admin typed: feedback and reports always use that.
 * Table public.student_nicknames (20261210030000): an admin or a teacher of the child's class reads,
 * adds and removes.
 */

// student_nicknames is newer than the generated types.
const db = supabase as any;

export interface NicknameRow {
  id: string;
  student_id: string;
  nickname: string;
}

export const MAX_NICKNAME = 40;

/** A typed nickname as it will be stored, or why it cannot be. */
export function checkNickname(raw: string, officialName: string, existing: string[]): { ok: true; value: string } | { ok: false; why: string } {
  const value = raw.replace(/\s+/g, " ").trim();
  if (!value) return { ok: false, why: "Type the nickname first." };
  if (value.length > MAX_NICKNAME) return { ok: false, why: `Keep it under ${MAX_NICKNAME} letters.` };
  if (value.toLowerCase() === officialName.replace(/\s+/g, " ").trim().toLowerCase()) {
    return { ok: false, why: "That is already the child's official name." };
  }
  if (existing.some((n) => n.toLowerCase() === value.toLowerCase())) return { ok: false, why: "Already saved." };
  return { ok: true, value };
}

/** Every nickname of the children on a roster, in one read. */
export function useRosterNicknames(classId: string, studentIds: string[]) {
  const ids = [...studentIds].sort();
  return useQuery({
    queryKey: ["student-nicknames", classId, ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await db
        .from("student_nicknames")
        .select("id, student_id, nickname")
        .in("student_id", ids)
        .order("created_at");
      if (error) throw error;
      const byStudent = new Map<string, NicknameRow[]>();
      for (const r of (data ?? []) as NicknameRow[]) {
        const list = byStudent.get(r.student_id) ?? [];
        list.push(r);
        byStudent.set(r.student_id, list);
      }
      return byStudent;
    },
  });
}

export function StudentNicknames({
  classId,
  studentId,
  officialName,
  nicknames,
  unavailable,
}: {
  classId: string;
  studentId: string;
  officialName: string;
  nicknames: NicknameRow[];
  /** The list could not be read (or the table is not there yet): show nothing editable. */
  unavailable?: boolean;
}) {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["student-nicknames", classId] });

  const add = useMutation({
    mutationFn: async (value: string) => {
      const { data: auth } = await supabase.auth.getUser();
      const { error } = await db
        .from("student_nicknames")
        .insert({ student_id: studentId, nickname: value, class_id: classId, added_by: auth.user?.id });
      if (error) throw error;
    },
    onSuccess: () => {
      setText("");
      setAdding(false);
      void refresh();
    },
    onError: (e: any) =>
      toast.error(/duplicate|unique/i.test(String(e?.message)) ? "That nickname is already saved." : "The nickname was not saved."),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from("student_nicknames").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void refresh(),
    onError: () => toast.error("The nickname was not removed."),
  });

  if (unavailable) return null;

  const submit = () => {
    const c = checkNickname(text, officialName, nicknames.map((n) => n.nickname));
    if (c.ok === false) {
      toast.error(c.why);
      return;
    }
    add.mutate(c.value);
  };

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label={`Class nicknames for ${officialName}`}>
      {nicknames.map((n) => (
        <span
          key={n.id}
          className="inline-flex items-center gap-1 rounded-full border border-hec-line bg-hec-sunken py-0.5 pl-2.5 pr-1 text-hec-small text-hec-ink"
        >
          {n.nickname}
          <button
            type="button"
            className="rounded-full p-0.5 text-hec-ink-soft hover:bg-hec-raised hover:text-hec-ink disabled:opacity-50"
            aria-label={`Remove nickname ${n.nickname}`}
            disabled={remove.isPending}
            onClick={() => remove.mutate(n.id)}
          >
            <X className="h-3 w-3" aria-hidden />
          </button>
        </span>
      ))}
      {adding ? (
        <form
          className="inline-flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            autoFocus
            value={text}
            maxLength={MAX_NICKNAME}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setAdding(false);
                setText("");
              }
            }}
            placeholder="Nickname"
            aria-label={`New nickname for ${officialName}`}
            className="h-7 w-32 rounded-hec-md border border-hec-line-strong bg-hec-surface px-2 text-hec-small text-hec-ink"
          />
          <button
            type="submit"
            disabled={add.isPending}
            className="h-7 rounded-hec-md bg-hec-action px-2 text-hec-small text-hec-on-action disabled:opacity-50"
          >
            Save
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-hec-line-strong px-2 py-0.5 text-hec-small text-hec-ink-soft hover:text-hec-ink"
        >
          <Plus className="h-3 w-3" aria-hidden />
          {nicknames.length ? "Add" : "Add class nickname"}
        </button>
      )}
    </div>
  );
}
