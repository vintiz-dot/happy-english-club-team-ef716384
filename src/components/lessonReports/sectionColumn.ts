/**
 * Aurelia C11 (R14-TEACHER N1): one frame for the pages of "Class notes & reports".
 *
 * The shell's section strip sits on the column the page's outermost `Page` measures (`Page.tsx`, `.hec-strip-col`). The
 * Journal, Exam reports and Level defence are `workspace` pages; Lesson reports, the Lesson monitor and a lesson report
 * were `reading max-w-4xl`, so the strip jumped sideways between the tabs (48 px at 1280, 128 px from 1440). These three
 * are now `workspace` too, and keep their reading width in this inner column, which starts at the frame's left edge,
 * where the strip and the title start: the old reading Page's content width (`max-w-4xl` less its 32 px gutters, 52rem;
 * below `lg` the column is narrower than that anyway) and the Page's own rhythm between sections.
 *
 * Imports nothing.
 */
export const SECTION_READING_COLUMN = "w-full min-w-0 max-w-[52rem] space-y-8 lg:space-y-12";
