/**
 * Shared bits of the student "looking" pages (Project Aurelia STU-LOOKING): one quiet reading frame.
 *
 * The shell's <main> already carries the page gutters (px-4) and the top padding, so a page's `Page` keeps only its
 * width and its rhythm: the same fit the rebuilt home uses (HOME_PAGE_FIT in home/BandHome.tsx). If the shell ever
 * drops its gutters, delete LOOK_FIT where it is used and the Page carries its own.
 */
export const LOOK_FIT = "px-0 pt-0 sm:px-0 lg:px-0 lg:pt-2";
