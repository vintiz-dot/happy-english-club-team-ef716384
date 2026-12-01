# C6-TCH: teacher portal minors (R9-TEACHER)

## Where I am / next step
All assigned items done and committed on `aurelia/c6-tch`. Code-review run and suites passed (see below). The lead integrates. Nothing was run in a browser (no dev server by rule): every state below is judged from code, so recapture at 390 / 1024 / 1280.

## R9 Minors
| Id | State | What |
|---|---|---|
| N1 | Fixed | `NowNext.tsx`: the quiet links are a two-column grid below `xl`, an odd last link across both columns (`[&>a:last-child:nth-child(odd)]:col-span-2`), so none stands alone at 390 or 1024; from `xl` one wrapping row as before. The voice session's `RollCallLessonAction` (owner-approved) sits right after the links, inside the same `<p>`. |
| N2 | Fixed | The Materials tab says only what is true: every link but Language support opens on this class; Language support reads no class, so the sentence says you choose it there. Words follow the menu (Language support, Resources, Assignments, Journal, Smart upload) in three groups (teach / homework and notes / files). The home's hero link "Materials" is now "Resources" (the page it opens; the menu already calls that page Resources, so no menu change is needed). |
| N3 | Fixed | `ClassLessonsBlock.tsx` reads `useRegisterNotes` like the home: "Not saved", "N changes not saved" and "Still saving" show beside the state, and the row's link takes the note's own action ("Open and try again", "Finish marking"). |
| N5 | Partly | Wording fixed in `AttendanceDrawer.tsx`: "Register saved · Sunflowers, 11:09 lesson" (no-break space keeps the time with "lesson"). The toast OFFSET is not done: sonner 1.7.4 has no per-toast position or offset, only the Toaster's `offset`, and `ui/sonner.tsx` is a shell file (see lead lines). |
| N6 | Fixed | `LiveEngagementHUD.tsx`: only Present and Late count as here (Excused and unmarked are neither counted nor "quiet"); an Excused chip reads "Excused" like Absent; between lessons the panel is one still line "No lesson running" with a grey dot and no meter. |
| N7 | Fixed | The Journal's class note sits inside the Class journals tab, so Student and Private journals no longer carry it. |
| N8 | Fixed | Launcher comment corrected (the tab may cover up to 12 px of a phone's content column, never a control); the observer is now a `ResizeObserver` on `<main>` and its direct children, at most one measure per 400 ms, not a MutationObserver on the whole body. Test updated. |
| R8 N3 | Fixed | The failed-save footer says "Not saved" once (the badge). The sentence is "Your marks are still here. Try again sends them again." and the alert is "At 14:32 the server said: ...". |
| Payroll h1 | Fixed | `TeacherPayroll.tsx`: an unavailable Amount Earned is a quiet body-size line, never an h1-sized string. |
| R8 N7 | Left | The toast's 400 ms entrance is sonner's; no `toastOptions` duration in my files fixes it. |

## Capturable states (preview, no click)
- `?screen=c6-home-links` (NOW card links; at 390: `phone.html?w=390&h=844&q=screen%3Dc6-home-links`; also 1024 and 1280)
- `?screen=c6-class-materials`
- `?screen=c6-class-next-failed` (the autopilot opens the calendar's register and presses Save; the fake answers 503)
- `?screen=c6-class-between` (Live engagement still line)
- `?screen=c6-journal-class-note` (note inside the Class tab; switch tab by URL is not possible, the page opens on Class)
- Payroll's unavailable figure: the existing `?screen=c1-teacher-payroll`
- New file `preview/visual-ux/screens/c6tch.ts`, registered by one line in `screens/index.ts`.

## For the lead
- Toast offset (N5): in `src/components/ui/sonner.tsx` pass `offset` on the Toaster (sonner 1.7.4: a number or string applied to the edges; about 64 so a 44 px tab at the right edge is cleared from `md`), or lift the tab above a visible `[data-sonner-toaster]`. Both are shell files.
- No menu line needs to change for N2.
- Risk: `RollCallLessonAction` has `whitespace-nowrap` on the primary wording ("Daily voice reading · N of M done"). In a two-column phone grid it may exceed a half-width cell; give it `col-span-2` (voice session's file) if the capture shows it.
- Files outside my usual set that I touched, as the brief assigned: `AttendanceDrawer.tsx` (two strings), `ClassroomToolsLauncher.tsx` (comment, observer).
