Where I am / next step: Round 3 (aurelia/adm-sys-r3, base d6a3f30e) committed, see "Round 3" at the end; written, not run. Next: the lead type-checks and renders the states listed under Round 3 > Needs the lead. Earlier: Round 2 (aurelia/adm-sys-ops-r2) committed, see "Round 2" at the end; written, not run. Round 1 note follows. All five parts written and committed on `aurelia/fam-shell` (written, not run). Next: the lead type-checks and looks at the picker, the switcher menu, an announcement of each kind and the assistant panel at 375 px.

Base `431c410d`. Nothing was compiled, rendered or tested.

## Screens, dialogs and controls

| Piece | What was wrong | What changed | Loading / empty / failed / ready | Phone | Left |
|---|---|---|---|---|---|
| Child picker (`ProfilePicker.tsx`) | full-screen card blocked the family home for 2+ children; printed each child's date of birth; English only | does not open on `/family/dashboard`; waits for the remembered choice to be read (`isHydrated`); a calm Radix dialog: serif title "Who is this for?" with Vietnamese beneath, one 56 px button per child with the FULL name (wraps, never cut) and an initial in a circle, no date of birth, focus on the first child, no Escape or outside-click dismissal (as before it must be answered) | loading: nothing (as before); empty / one child: nothing (as before); failed read: nothing (as before); ready: dialog | yes (`w-[calc(100%-2rem)]`, scrolls inside 85dvh) | no class line: the picker's data (`id, full_name, date_of_birth`) has no class and I did not add a query |
| Switcher (`ProfileSwitcher.tsx`) | menu showed each child's date of birth; trigger said "Select Student"; English only | trigger names the child in full (wraps) and has an aria-label "Child being viewed: <name>"; menu items 44 px, full names, current child marked with the word "Viewing" (Vietnamese beside it) and a tick; no date of birth | unchanged (renders nothing until the two lookups answer) | yes (the shell's existing row rules still apply to the trigger) | |
| Announcements (`useAnnouncements.ts`, `announcements/*`) | footer bar covered the family and student bottom bar; toast covered the assistant button; banner and sticky strip used the old primary colour; popup was not a dialog | hook returns `isError` and `refetch` too; banner and sticky strip with no colours of their own: ink on a sunken paper strip with a hairline (the admin's colours still win; a custom background with no text colour keeps the old light text); footer strip on a phone for student and family sits above the bottom bar, under the assistant button, with room kept on the right; toast moved above the assistant button; popup is `role="dialog"`, labelled with its title, Escape dismisses it like its close button; regions labelled "Announcement" | a failed read renders nothing and throws nothing (the renderer only reads `announcements`) | yes | see Needs the lead (sticky strip covers the header) |
| Assistant panel (`AssistantChat.tsx`) | AI named only by a sparkle; answers looked like page facts; a failed send added a "Sorry" message and lost the typed text | every assistant answer has "Assistant · AI" above it and a dashed border on a sunken wash (page facts are solid on paper); one reminder line under the box, "The assistant can be wrong. The teacher's report is the record." (English with Vietnamese beneath for a family); the existing scope line kept; transcript is a `role="log"` `aria-live="polite"` region, focusable; input labelled "Your message"; Enter sends, Shift+Enter a new line, the Enter that confirms a Vietnamese IME word does not send; a failed send takes the message back out of the transcript, leaves it in the box and shows an alert with Retry | history loading kept; failed send: alert + Retry; ready | yes | |
| Launcher (`AssistantLauncher.tsx`) | header "HEC Assistant"; offered to every student | header "AI assistant" (Vietnamese beneath for a family); dialog role; Escape closes and returns focus to the bubble; not offered to a signed-in student whose age band is early (`useAgeBand`, only once the date of birth is known) | n/a | bubble at 4.75 rem above the bar; panel at 8.5 rem; page padding is 9 rem (read in `Layout.tsx`), so it clears the last card at 375 px | on the family home the bubble still shows beside the page's own "Ask a question" button, see Needs the lead |
| Proposal card (`ProposalCard.tsx`) | no focus management | `role="group"` with a label; Cancel (the safe action) takes focus when the card appears; Confirm / Change / Cancel and every line unchanged | n/a | yes | The applied / refused / undone sentences are built in `AssistantChat` from what the server answers; not touched |

## Defect fixes

- The family home is no longer blocked by the picker: `ProfilePicker.tsx:106` (`pathname === "/family/dashboard"` returns null). Before: a family with 2+ children and no stored choice saw a full-screen picker over the home. After: none there; everywhere else as before.
- No date of birth on the picker or the menu: `ProfilePicker.tsx` (whole dialog), `ProfileSwitcher.tsx` (items). Before: "DOB: 12/3/2018" and a date under each name.
- Footer strip over the bottom bar: `FooterBarAnnouncement.tsx` (`aboveBar`). Before: fixed at `bottom-0`, z 150, over the family and student bar. After: above it on a phone.
- Toast over the assistant button: `ToastAnnouncement.tsx` position classes (9 rem on a phone, `sm:bottom-24`).
- A failed send lost the typed text: `AssistantChat.tsx` `send()` catch.

## Strings added (`src/lib/copy/family.ts`, all `draft: true`)

| Key | English | Vietnamese draft |
|---|---|---|
| picker.title | Who is this for? | Dành cho con nào? |
| picker.body | Choose a child to see their pages. You can change this at any time from the top of the page. | Chọn một con để xem các trang của con. Bạn có thể đổi bất cứ lúc nào ở đầu trang. |
| switcher.viewing | Viewing | Đang xem |
| switcher.label | Child being viewed | Con đang xem |
| assistant.panelTitle | AI assistant | Trợ lý AI |
| assistant.name | Assistant | Trợ lý |
| assistant.reminder | The assistant can be wrong. The teacher's report is the record. | Trợ lý có thể sai. Báo cáo của giáo viên mới là hồ sơ chính thức. |
| assistant.retry | Retry | Thử lại |
| assistant.sendFailed | Your message was not sent. It is still in the box. | Tin nhắn chưa được gửi. Tin nhắn vẫn còn trong ô soạn. |
| assistant.messageLabel | Your message | Tin nhắn của bạn (key added; the textarea's aria-label is the English literal "Your message") |
| assistant.thinking | The assistant is writing | Trợ lý đang soạn câu trả lời |

## Needs the lead

- Family home: the floating bubble still shows beside the page's own "Ask a question" button. Hiding it "while that button is in view" needs the page's cooperation (an element to observe), so I left it. Smallest change: in `FamilyAssistant.tsx` add `data-assistant-door` to the button, then the launcher can observe it with an IntersectionObserver; or hide the launcher on `/family/dashboard` in `Layout.tsx` (R1 minor 13's fix).
- `StickyHeaderAnnouncement` is `fixed top-0` at z 150 and covers the shell's sticky header (and the child switcher) while shown; fixing it needs the shell to reserve space.
- The early-band rule is applied only to the student role (the child's own pages). A parent whose selected child is in the early band still gets the launcher; say if the owner wants that too.
- Announcements carry one title and one body (no Vietnamese field in `site_announcements` or `style_config`), so nothing could be made bilingual; admins write both languages into the text.
- `AssistantChat` still reads "Hi! I'm the HEC AI assistant" and the suggestions in English only (also for families); a family-copy pass for the suggestions needs the owner's Vietnamese.

## Needs backend

None.

## Files deleted

None.

## Calls untouched

For each edited file: line ranges as of this branch's HEAD. `git diff 431c410d -- <file>` shows no change inside the ranges, checked by reading the hunk list.

- `src/components/chat/AssistantChat.tsx`: the assistant request, `supabase.functions.invoke("chat", { body: { messages, context: { path, search, selected_student_id } } })` lines 213-222 and the `tool_errors` / `proposal` handling after it (223-243); `persist` 176-201; `confirmProposal` (calls `applyProposal`) 263-289; `changeProposal` 291-295; `cancelProposal` 297-300. Hunks in the file sit at 210 (`setFailed(null)` before the request), 245-248 (the catch of the same try, after the request and its error handling), 259 (`setFailed(null)` in `startNew`) and in the render; none touches those ranges. Undo is not in this file (it lives in the admin AI actions screen).
- `src/components/ProfilePicker.tsx`: selected-child storage is only through the context's `setStudentId` (lines 46, 55, 132), unchanged calls; the loading effect lines 21-83 is unchanged (the hunks are the imports, the `isHydrated` / `pathname` reads at 13-15 and the render from 100). `StudentProfileContext.tsx` was not opened for writing (the key `selected_student_id` and its API are as before).
- `src/hooks/useAnnouncements.ts`: dismissal queries and mutation 50-84 (`announcement_dismissals`, `dismiss`) unchanged; the four hunks are two destructurings (32, 152) and the two return objects (146, 210-211).
- `src/components/chat/ProposalCard.tsx`: `onConfirm`, `onChange`, `onCancel`, `busy` wiring and every sentence unchanged; the hunks add imports, a focus effect, a group role and a ref.
- `src/components/ProfileSwitcher.tsx`: the effect and the `setStudentId` plus invalidate calls are unchanged in content (the file was rewritten whole for line endings; `git diff -w --ignore-cr-at-eol 431c410d` shows only the render).


# Round 2 (aurelia/adm-sys-ops-r2, base 59204c4f; written, not run)

Where I am / next step: round 2 committed; the lead looks at the assistant panel as a family (suggestions with Vietnamese) and as an early-band child with each look, the picker on a child-only page as a family, the switcher with a long name at 375 px, and each announcement type above the student and family bottom bar.

## Review items (R1-ADMIN-SYSTEM-OPS)

| Item | Status | What changed |
|---|---|---|
| Major 6, assistant offered to an early-band child on Classic | done | `AssistantLauncher.tsx` decides from `natural.band` (the band from the date of birth alone, `useAgeBand.tsx`), not `band` (which `look === "classic"` shifts one band up). |
| Minor 10, AI label, focus, motion | done | "Assistant (AI)" is read aloud (no `aria-hidden`); opening the panel moves focus into it (`tabIndex={-1}`, focused on open); message entrances follow `useMotionLevel` like `ProposalCard` (full: fade + 6 px; calm: fade; off: none). |
| R3-FAMILY-HOME Major 2 (lead's message) | done | `ProfilePicker.tsx`: a family login gets a quiet "Back to the family home / Về trang chủ của gia đình" after the list, and Escape does the same (`navigate("/family/dashboard")`, where the picker never opens). Focus still lands on the first child. Other roles keep the old behaviour. How the child is stored is unchanged. |
| Interface 5 self-review | done | Family suggestions with Vietnamese beneath (the button still sends the same English line); family greeting and intro bilingual. Switcher: the trigger grows to two lines for a long name instead of overflowing its fixed height; the menu is titled "Choose a child / Chọn con". Announcements: the footer strip and the toast sit on the bottom bar's measured height (`--hec-bottom-bar`, taller in the early band) instead of a fixed 4.5 rem / 9 rem; the sticky-header strip, in Ivory, is in the page flow above the shell (the renderer comes before the routes), so it no longer covers the shell header or the switcher; elsewhere it is the old fixed strip. |

## The launcher's truth table (signed-in role x child's natural band x look)

| Role | Natural band | Look | Offered |
|---|---|---|---|
| student | early | Playful | no |
| student | early | Classic | no (was yes: the bug) |
| student | young / junior / teen | either | yes |
| student | unknown (no date of birth yet) | either | yes (as before) |
| family | any, including early | either | yes (the parent reads it) |
| admin / teacher | n/a | n/a | yes |

## Strings added (`src/lib/copy/family.ts`, all `draft: true`)

| Key | English | Vietnamese draft |
|---|---|---|
| picker.back | Back to the family home | Về trang chủ của gia đình |
| assistant.hello | Hello. I'm the HEC assistant (AI). | Xin chào. Tôi là trợ lý HEC (AI). |
| assistant.familyIntro | Ask me about your children's progress, lessons, homework or invoices. I can only see your own family, and I can't change anything. | Hãy hỏi tôi về tiến bộ, buổi học, bài tập về nhà hoặc hóa đơn của con. Tôi chỉ xem được hồ sơ của gia đình bạn và không thay đổi được gì. |
| assistant.suggest.progress | How is my child doing this month? | Tháng này con tôi học thế nào? |
| assistant.suggest.lastLesson | What did they learn in the last lesson? | Buổi học vừa rồi con học gì? |
| assistant.suggest.homework | Is there any homework? | Con có bài tập về nhà không? |
| assistant.suggest.invoice | Explain this month's invoice | Giải thích hóa đơn tháng này |

## Calls untouched

`git diff 59204c4f -- src/components/chat/AssistantChat.tsx`: the `chat` request, `persist`, `confirmProposal` / `applyProposal`, `changeProposal`, `cancelProposal` are outside every hunk; the suggestion buttons call the same `send()` with the same English strings. `ProfilePicker.tsx` / `ProfileSwitcher.tsx`: `setStudentId` calls and the student lookups unchanged; leaving the picker only navigates. Announcements: `dismiss` untouched.

## Needs the lead

- The sticky-header strip in Ivory now pushes the shell down; if the shell later reserves space for it, it can go back to fixed.
- Family home: the floating bubble still shows beside the page's own "Ask a question" button (round 1 note, unchanged).

## Round 3 (ADM-SYS-R3, branch `aurelia/adm-sys-r3` from `d6a3f30e`; written, not run)

Against `docs/project-aurelia/reviews/R2-ADMIN-SYSTEM-OPS.md`, interface 5 (child picker, announcements, assistant panel).

| Finding | State | Where |
|---|---|---|
| m8 panel opens at 420 ms and ignores the app's Off level | done | `AssistantLauncher.tsx`: `useMotionLevel()`; full = `animate-in fade-in slide-in-from-bottom-2 duration-hec-overlay` (280 ms), calm = fade only, off = no entrance class at all. `animate-hec-in` is no longer used there |
| Check e: should a family's launcher follow its children's bands? | kept as it is, by the lead's ruling | A family login is offered the assistant whatever its children's ages (`AssistantLauncher.tsx:56`, unchanged): the parent reads it. What follows the children is the server's scope (the chat function's context from the JWT and the selected child), unchanged |
| Unify the `--hec-bottom-bar` fallbacks | not done | the toast and Layout fallbacks are in shell files (not mine); the launcher's own fallback is unchanged |
| Captures of picker, switcher, announcements, panel | not done | needs the preview (Needs the lead) |

See the Writes note in `ADM-TEACHING.md` Round 3 (one note for the whole branch). No call or storage in this package changed.

### Owner decisions
- A family is offered the assistant whatever its children's ages (lead's ruling, round 3). A child (student login) in the early band, by date of birth, is not offered it. Say if a family whose children are all in the early band should not see it either.

### Needs the lead
- Preview with the motion level set to full, calm and off (the app's own setting), the assistant opened on a phone (375 px) as student and as family: full rises 8 px and fades in 280 ms, calm only fades, off appears at once.
- One `--hec-bottom-bar` fallback across the launcher (3.75 rem), footer strip (4.5 rem), toast (0 px) and Layout (5.5 rem).
