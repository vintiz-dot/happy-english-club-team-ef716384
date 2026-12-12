/**
 * AssistantChat — the HEC assistant panel.
 *
 * A context-aware, strictly READ-ONLY helper. All answers are grounded in
 * what the signed-in user is allowed to see: the edge function queries the
 * database with the caller's own JWT, so RLS — not the model — decides what
 * comes back.
 *
 * PERSISTENCE, without giving the assistant a write path: the `chat` edge
 * function still performs ZERO writes. Saving is a CLIENT action here —
 * the browser writes the transcript it already holds into chat_conversations
 * / chat_messages, which are own-row RLS tables (USING *and* WITH CHECK on
 * user_id = auth.uid(), and user_id defaults to auth.uid() so it can't be
 * forged). The model never sees these tables and has no tool that touches
 * them, so no prompt injection can write, edit or read another user's
 * history. Worst case for a hostile client is writing junk into its own
 * rows, which the length CHECKs bound.
 *
 * CONTEXT. Each turn also sends the page the user is on and the child the
 * profile switcher has selected. Both are hints the function checks, not
 * claims it trusts: a page's record is only named if the user can read it,
 * and a selected child only counts if it is one of the user's own. Without
 * them "how is this student doing?" had no answer, and a login shared by
 * siblings was answered as whichever child's name sorted first.
 */
import { useRef, useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { applyProposal, type AiProposal } from "@/lib/aiActions";
import { ProposalCard } from "./ProposalCard";
import { CheckedChangesCard } from "./CheckedChangesCard";
import { readCheckedProposal, type CheckedProposal } from "@/lib/assistantChanges";
import { showSeal } from "@/components/fx/showSeal";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useIvory } from "@/hooks/useIvory";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Send, Loader2, RotateCcw, ShieldCheck, AlertCircle } from "lucide-react";
import { familyCopy, type FamilyCopyKey } from "@/lib/copy/family";
import { dur, ease, useMotionLevel } from "@/components/fx/motion";
import { WeatherBackdrop, WeatherCardAccent } from "@/components/fx/WeatherAtmosphere";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const ROLE_SUGGESTIONS: Record<string, string[]> = {
  family: [
    "How is my child doing this month?",
    "What did they learn in the last lesson?",
    "Is there any homework?",
    "Explain this month's invoice",
  ],
  student: [
    "When is my next class?",
    "Help me review my vocabulary",
    "Explain my last mistakes",
    "How many points do I have?",
    "What did we do in class?",
  ],
  teacher: [
    "What are my lessons today?",
    "Who was absent this week?",
    "Who has gone quiet in my classes?",
    "Summarise my last lesson",
    "Draft parent feedback for a student",
  ],
  // Each of these is one the assistant has a tool for. The old admin list
  // asked for things it could not look up, so the first impression was a
  // refusal.
  admin: [
    "What's on the schedule today?",
    "Who still owes tuition this month?",
    "Who was absent today?",
    "Set up a new student",
    "Record a tuition payment",
  ],
};

/**
 * A family's suggestions, with Vietnamese beneath (drafts in the family copy).
 * The button sends the SAME English line as before; the Vietnamese is for reading.
 */
const FAMILY_SUGGESTION_KEYS: FamilyCopyKey[] = [
  "assistant.suggest.progress",
  "assistant.suggest.lastLesson",
  "assistant.suggest.homework",
  "assistant.suggest.invoice",
];

/** What the panel says it can do, per role — "your own records" is wrong for staff. */
const ROLE_COPY: Record<string, { intro: string; placeholder: string; scope: string }> = {
  admin: {
    intro: "Ask me about any student, class, lesson or tuition balance, or ask me to set something up, like a new student or a tuition payment. Nothing changes until you confirm it.",
    placeholder: "Ask, or tell me what to set up…",
    scope: "sees the whole school",
  },
  teacher: {
    intro: "Ask me about your lessons, classes, attendance and students. I can only see your own classes — and I can't change anything.",
    placeholder: "Ask about your classes and students…",
    scope: "sees only your classes",
  },
  family: {
    intro: "Ask me about your children's progress, lessons, homework or invoices. I can only see your own family — and I can't change anything.",
    placeholder: "Ask about your child's learning…",
    scope: "sees only your family's records",
  },
  student: {
    intro: "Ask me about progress, lessons, homework or points. I can only see what you can see — and I can't change anything.",
    placeholder: "Ask me anything about your learning…",
    scope: "sees only your own records",
  },
};

/** One line of the panel's own words: Vietnamese first with English beneath for a family (staff/students read English only). */
function Words({ k, vi }: { k: FamilyCopyKey; vi: boolean }) {
  if (!vi) return <>{familyCopy[k].en}</>;
  return (
    <>
      <span lang="vi">{familyCopy[k].vi}</span>
      <span className="block font-normal opacity-80">{familyCopy[k].en}</span>
    </>
  );
}

export function AssistantChat({ className }: { className?: string }) {
  const { user, role } = useAuth();
  const location = useLocation();
  const { studentId: selectedStudentId } = useStudentProfile();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  // An admin's set-up plan waiting for Confirm. Never saved: reload the
  // page and it is gone, which is the safe way for it to go.
  const [proposal, setProposal] = useState<AiProposal | null>(null);
  // Changes that touch a bill: each line has its own button (CheckedChangesCard).
  const [checked, setChecked] = useState<CheckedProposal | null>(null);
  const [applying, setApplying] = useState(false);
  // A send that failed: the words stay in the box and Retry sends them again (nothing is added to the transcript).
  const [failed, setFailed] = useState<{ text: string; detail: string } | null>(null);
  const conversationId = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // The panel renders in the student area (listed), the family area and the
  // classroom tools: the system's classes only on a listed route.
  const ivory = useIvory();

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy, proposal, checked]);

  // Resume the most recent conversation. RLS means this can only ever return
  // the signed-in user's own rows.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) { setLoadingHistory(false); return; }
      try {
        const { data: convs } = await (supabase as any)
          .from("chat_conversations")
          .select("id")
          .order("updated_at", { ascending: false })
          .limit(1);
        const conv = (convs || [])[0];
        if (!conv || cancelled) { setLoadingHistory(false); return; }
        conversationId.current = conv.id;
        const { data: msgs } = await (supabase as any)
          .from("chat_messages")
          .select("role, content")
          .eq("conversation_id", conv.id)
          .order("created_at", { ascending: true })
          .limit(100);
        if (!cancelled && msgs?.length) {
          setMessages(msgs.map((m: any) => ({ role: m.role, content: m.content })));
        }
      } catch {
        /* persistence is a convenience — never block chatting on it */
      } finally {
        if (!cancelled) setLoadingHistory(false);
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  /** Persist one exchange. Best-effort: a failure must not lose the reply. */
  const persist = async (userMsg: string, assistantMsg: string) => {
    if (!user) return;
    try {
      if (!conversationId.current) {
        const { data: created } = await (supabase as any)
          .from("chat_conversations")
          // user_id is omitted on purpose — the column defaults to
          // auth.uid(), so the client cannot claim another user.
          .insert({ title: userMsg.slice(0, 80) })
          .select("id")
          .single();
        if (!created?.id) return;
        conversationId.current = created.id;
      }
      await (supabase as any).from("chat_messages").insert([
        { conversation_id: conversationId.current, role: "user", content: userMsg.slice(0, 8000) },
        { conversation_id: conversationId.current, role: "assistant", content: assistantMsg.slice(0, 8000) },
      ]);
      await (supabase as any)
        .from("chat_conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", conversationId.current);
    } catch {
      /* silent — the conversation is still on screen */
    }
  };

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || busy) return;
    const next: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages(next);
    setInput("");
    setProposal(null);
    setFailed(null);
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("chat", {
        body: {
          messages: next,
          context: {
            path: location.pathname,
            search: location.search,
            selected_student_id: selectedStudentId ?? null,
          },
        },
      });
      if (error) {
        let detail = error.message;
        try {
          const b = await (error as any).context?.json?.();
          if (b?.error) detail = b.error;
        } catch { /* keep default */ }
        throw new Error(detail);
      }
      if (data?.success === false) throw new Error(data.error || "The assistant had a problem");

      // Tool failures are otherwise invisible: the model turns a failed query
      // into a polite "I don't have that information", so a broken column can
      // look for weeks like a weak model. Log them where we can see them.
      if (Array.isArray(data?.tool_errors) && data.tool_errors.length) {
        console.warn("[HEC assistant] data tools failed:", data.tool_errors);
      }
      // The same for the model: when Claude could not be reached the older
      // model answers instead, and nothing on screen says so.
      if (data?.fallback_reason) {
        console.warn(`[HEC assistant] answered by ${data.model} instead of Claude:`, data.fallback_reason);
      }

      const reply = String(data.reply || "");
      setMessages((m) => [...m, { role: "assistant", content: reply }]);
      if (data?.proposal && Array.isArray(data.proposal.summary)) setProposal(data.proposal as AiProposal);
      // Only an admin is ever sent one, and every button on it is checked again by the database.
      setChecked(role === "admin" ? readCheckedProposal(data?.checked_proposal) : null);
      void persist(content, reply);
    } catch (e: any) {
      // Keep what was typed: take the message back out of the transcript, put it back in the box, offer Retry.
      setMessages(messages);
      setInput(content);
      setFailed({ text: content, detail: e?.message || "something went wrong" });
    } finally {
      setBusy(false);
    }
  };

  /** Start fresh. The old conversation stays saved and browsable later. */
  const startNew = () => {
    conversationId.current = null;
    setMessages([]);
    setProposal(null);
    setChecked(null);
    setFailed(null);
  };

  /** Confirm: the database checks the plan again and does all of it or none. */
  const confirmProposal = async () => {
    if (!proposal || applying) return;
    setApplying(true);
    try {
      const result = await applyProposal(proposal);
      const reply = result.ok
        ? `Done:\n${(result.summary ?? []).map((l) => `• ${l}`).join("\n")}\n\nI'm opening the student's page. You can undo all of this in one click.`
        : `I couldn't do that, so nothing was changed:\n${(result.problems ?? []).map((p) => `• ${p}`).join("\n")}`;
      setMessages((m) => [...m, { role: "user", content: "Confirm" }, { role: "assistant", content: reply }]);
      void persist("Confirm", reply);
      setProposal(null);
      if (result.ok) {
        // The server has answered yes: one Seal for the whole all-or-nothing plan.
        showSeal("Done");
        // Every screen showing this student, family or bill is now stale.
        await queryClient.invalidateQueries();
        if (result.open_path) navigate(result.open_path);
      }
    } catch (e: any) {
      setMessages((m) => [
        ...m,
        { role: "assistant", content: `Sorry, that didn't go through and nothing was changed: ${e.message || "unknown error"}.` },
      ]);
    } finally {
      setApplying(false);
    }
  };

  const changeProposal = () => {
    setProposal(null);
    setMessages((m) => [...m, { role: "assistant", content: "What should I change?" }]);
    inputRef.current?.focus();
  };

  const cancelProposal = () => {
    setProposal(null);
    setMessages((m) => [...m, { role: "assistant", content: "Cancelled. Nothing was changed." }]);
  };

  /** The card of bill changes was closed: say in the conversation what happened to each line. */
  const closeChecked = (outcome: string[]) => {
    setChecked(null);
    const reply = outcome.join("\n");
    setMessages((m) => [...m, { role: "assistant", content: reply }]);
    void persist("(closed the card)", reply);
  };

  const copy = ROLE_COPY[role || "student"] || ROLE_COPY.student;
  // A family reads English with Vietnamese beneath; staff and students keep the panel's English.
  const bilingual = role === "family";
  // Each suggestion: the line it sends (English, as before) and, for a family, its Vietnamese beneath.
  const suggestions: { send: string; vi?: string }[] = bilingual
    ? FAMILY_SUGGESTION_KEYS.map((k) => ({ send: familyCopy[k].en, vi: familyCopy[k].vi }))
    : (ROLE_SUGGESTIONS[role || "student"] || ROLE_SUGGESTIONS.student).map((s) => ({ send: s }));
  // A message arriving: fade and a 6 px rise, following the app's own Calm / Off (calm: fade only; off: none).
  const motionLevel = useMotionLevel();
  const arrive =
    motionLevel === "off"
      ? { initial: false as const }
      : {
          initial: { opacity: 0, y: motionLevel === "calm" ? 0 : 6 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: dur.reveal, ease },
        };

  return (
    <div className={cn("relative flex flex-col min-h-0", className)}>
      <WeatherBackdrop surface={ivory ? "light" : "dark"} placement="bottom" className="z-10" />
      {/* Transcript */}
      {/* Ivory: the scrolling transcript can be reached and scrolled with the keyboard. */}
      <div
        ref={scrollRef}
        className={ivory ? "flex-1 min-h-0 overflow-y-auto space-y-3 rounded-hec-sm pr-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring" : "flex-1 min-h-0 overflow-y-auto space-y-3 pr-1"}
        tabIndex={0}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
      >
        {loadingHistory && messages.length === 0 && (
          <div className={ivory ? "flex items-center justify-center gap-2 py-12 text-hec-ink-soft" : "flex items-center justify-center py-10 text-muted-foreground gap-2"}>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className={ivory ? "text-hec-small" : "text-xs"}>Loading your conversation…</span>
          </div>
        )}
        {!loadingHistory && messages.length === 0 && (
          <div className="py-6 text-center space-y-3">
            {/* Ivory: a quiet sunken tile with a brass mark, no gradient. */}
            <div className={ivory ? "mx-auto grid h-11 w-11 place-items-center rounded-hec-md bg-hec-sunken text-hec-brass" : "mx-auto h-11 w-11 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-md"}>
              <Sparkles className={ivory ? "h-6 w-6" : "h-6 w-6 text-white"} />
            </div>
            {bilingual ? (
              <>
                <p className={ivory ? "text-hec-body font-semibold text-hec-ink" : "text-sm font-semibold"}>
                  <Words k="assistant.hello" vi />
                </p>
                <p className={ivory ? "mx-auto max-w-[300px] text-hec-small text-hec-ink-soft" : "text-xs text-muted-foreground max-w-[300px] mx-auto"}>
                  <Words k="assistant.familyIntro" vi />
                </p>
              </>
            ) : (
              <>
                <p className={ivory ? "text-hec-body font-semibold text-hec-ink" : "text-sm font-semibold"}>Hi! I'm the HEC AI assistant.</p>
                <p className={ivory ? "mx-auto max-w-[280px] text-hec-small text-hec-ink-soft" : "text-xs text-muted-foreground max-w-[280px] mx-auto"}>{copy.intro}</p>
              </>
            )}
            <div className={ivory ? "flex flex-wrap justify-center gap-2 pt-1" : "flex flex-wrap gap-1.5 justify-center pt-1"}>
              {suggestions.map((s) => (
                <button
                  key={s.send}
                  type="button"
                  onClick={() => send(s.send)}
                  className={
                    ivory
                      ? cn(
                          "min-h-hec-target border border-hec-line-strong bg-hec-raised px-4 py-2 text-hec-small text-hec-ink transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring",
                          // Two lines (English, Vietnamese beneath) read better in a soft rectangle than a pill.
                          s.vi ? "w-full rounded-hec-md text-left" : "rounded-full",
                        )
                      : "text-[11px] rounded-full border px-3 py-1.5 hover:bg-muted/60 transition-colors text-muted-foreground"
                  }
                >
                  {s.vi ? (
                    <>
                      <span lang="vi">{s.vi}</span>
                      <span className="block text-hec-caption text-hec-ink-soft">{s.send}</span>
                    </>
                  ) : (
                    s.send
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((m, i) => (
            <motion.div
              key={i}
              {...arrive}
              className={cn("flex flex-col", m.role === "user" ? "items-end" : "items-start")}
            >
              {/* Every answer is named: written by the assistant (AI), not a record the teacher approved.
                  The word "AI" is read out too: it is the label, not decoration. */}
              {m.role === "assistant" && (
                <span className="mb-1 flex items-center gap-1 pl-1 text-hec-caption font-medium text-hec-ink-soft">
                  <Sparkles className="h-3 w-3 shrink-0 text-hec-brass" aria-hidden />
                  <span>
                    <Words k="assistant.name" vi={false} /> (AI)
                  </span>
                </span>
              )}
              <div
                className={
                  ivory
                    ? cn(
                        // The person's words in ink, the assistant's on a surface with a hairline.
                        "max-w-[85%] whitespace-pre-wrap break-words rounded-hec-lg px-4 py-2 text-hec-small",
                        m.role === "user"
                          ? "rounded-br-hec-sm bg-hec-action text-hec-on-action"
                          : "rounded-bl-hec-sm border border-dashed border-hec-line-strong bg-hec-sunken text-hec-ink",
                      )
                    : cn(
                        "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap",
                        m.role === "user"
                          ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white rounded-br-md"
                          : "bg-muted/60 ring-1 ring-border/50 rounded-bl-md",
                      )
                }
              >
                {m.content}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {proposal && (
          <ProposalCard
            proposal={proposal}
            busy={applying}
            onConfirm={confirmProposal}
            onChange={changeProposal}
            onCancel={cancelProposal}
          />
        )}

        {checked && <CheckedChangesCard key={checked.proposal_id} proposal={checked} onClose={closeChecked} />}

        {busy && (
          <div className="flex justify-start" role="status">
            <span className="sr-only"><Words k="assistant.thinking" vi={false} /></span>
            <div className={ivory ? "rounded-hec-lg rounded-bl-hec-sm border border-hec-line bg-hec-surface px-4 py-2" : "rounded-2xl rounded-bl-md bg-muted/60 ring-1 ring-border/50 px-3.5 py-2.5"}>
              <Loader2 className={ivory ? "h-4 w-4 animate-spin text-hec-ink-soft" : "h-4 w-4 animate-spin text-violet-500"} />
            </div>
          </div>
        )}
      </div>

      {/* Composer */}
      <div className={ivory ? "relative z-20 space-y-2 pt-3" : "relative z-20 pt-3 space-y-1.5"}>
        {failed && (
          <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint px-3 py-2 text-hec-caption text-hec-ink">
            <AlertCircle className="h-4 w-4 shrink-0 text-hec-warn" aria-hidden />
            <span className="min-w-0 flex-1 break-words">
              <Words k="assistant.sendFailed" vi={bilingual} />
              <span className="block text-hec-ink-soft">{failed.detail}</span>
            </span>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => send(input.trim() || failed.text)}>
              {bilingual ? (
                <>
                  <span lang="vi">{familyCopy["assistant.retry"].vi}</span>
                  <span className="ml-1 font-normal text-hec-ink-soft">· {familyCopy["assistant.retry"].en}</span>
                </>
              ) : (
                <Words k="assistant.retry" vi={false} />
              )}
            </Button>
          </div>
        )}
        <div className="relative flex gap-2 items-end rounded-xl">
          <WeatherCardAccent variant="composer" surface={ivory ? "light" : "dark"} />
          <Textarea
            ref={inputRef}
            aria-label="Your message"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends; Shift+Enter makes a new line; the Enter that confirms a Vietnamese / IME word does not send.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(input);
              }
            }}
            placeholder={copy.placeholder}
            // Ivory: as tall as the two stacked buttons beside it (96 px), so a placeholder that wraps
            // to two lines at 375 ("Ask me anything about your learning…") is not cut.
            className={ivory ? "min-h-24 max-h-32 resize-none" : "min-h-[44px] max-h-32 resize-none text-sm"}
            rows={1}
            disabled={busy}
          />
          {/* Ivory: Send sits at the bottom, level with the field; "new conversation" above it. */}
          <div className={ivory ? "flex flex-col-reverse gap-2" : "flex flex-col gap-1"}>
            <Button
              size="icon"
              // Ivory: the primary (ink) button, 44 px, named; no gradient.
              className={ivory ? "shrink-0" : "h-9 w-9 shrink-0 bg-gradient-to-r from-violet-600 to-indigo-600 text-white"}
              disabled={busy || !input.trim()}
              onClick={() => send(input)}
              title="Send"
              aria-label={ivory ? "Send" : undefined}
            >
              <Send className="h-4 w-4" />
            </Button>
            {messages.length > 0 && (
              <Button
                size="icon"
                variant="ghost"
                className={ivory ? "shrink-0" : "h-9 w-9 shrink-0"}
                onClick={startNew}
                title="New conversation"
                aria-label={ivory ? "New conversation" : undefined}
                disabled={busy}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
        <p className={ivory ? "flex items-start gap-2 text-hec-caption font-normal text-hec-ink-soft" : "text-[10px] text-muted-foreground flex items-center gap-1"}>
          <ShieldCheck className={ivory ? "mt-0.5 h-4 w-4 shrink-0" : "h-3 w-3 shrink-0"} />
          <span className="min-w-0">
            {role === "admin" ? "Changes only when you confirm" : "Read-only"} · private to you · {copy.scope}
            {/* One line, in words: it can be wrong, and the teacher's report is the record. */}
            <span className="block">
              <Words k="assistant.reminder" vi={bilingual} />
            </span>
          </span>
        </p>
      </div>
    </div>
  );
}
