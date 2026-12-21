// The sidebar's one definition (src/lib/navSections.ts), bundled with esbuild and run in node.
// A merge of menu entries must never hide a page: every route a teacher or admin could reach
// before is still reachable from the definition, once.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' ' + JSON.stringify(extra) : '')); } };

const out = await build({ entryPoints: [resolve(repo, 'src/lib/navSections.ts')], bundle: true, format: 'esm', platform: 'neutral', write: false, logLevel: 'silent' });
const f = resolve(tmpdir(), `nav-sections.${process.pid}.mjs`);
writeFileSync(f, out.outputFiles[0].text);
const nav = await import(pathToFileURL(f).href);

const TEACHER_BEFORE = ['/dashboard', '/schedule', '/teacher/leaderboards', '/teacher/payroll', '/teacher/assignments', '/teacher/attendance',
  '/teacher/journal', '/teacher/exam-reports', '/teacher/vocabulary-audit', '/teacher/smart-upload', '/teacher/my-student-works',
  '/teacher/recorder', '/teacher/resources', '/teacher/books', '/teacher/language-support', '/teacher/class-reports'];
const ADMIN_BEFORE = ['/admin', '/students', '/teachers', '/admin?tab=classes', '/families', '/schedule', '/admin?tab=assignments', '/admin?tab=journal',
  '/admin?tab=exam-reports', '/admin?tab=finance', '/admin?tab=payroll', '/admin?tab=reports', '/admin?tab=automation', '/admin?tab=activity',
  '/admin?tab=ai-actions', '/admin?tab=data', '/admin?tab=stars-sync', '/admin?tab=audit-clips', '/admin?tab=announcements', '/admin?tab=reception',
  '/teacher/smart-upload', '/admin/student-work', '/teacher/recorder', '/teacher/books', '/teacher/language-support', '/teacher/class-reports'];

const paths = (groups) => nav.allMembers(groups).map((m) => m.path);
const dups = (a) => a.filter((x, i) => a.indexOf(x) !== i);

const t = nav.navGroupsFor('teacher', { pilot: true });
const tNo = nav.navGroupsFor('teacher', { pilot: false });
ok('teacher: every old route is reachable (pilot on)', TEACHER_BEFORE.every((p) => paths(t).includes(p)), TEACHER_BEFORE.filter((p) => !paths(t).includes(p)));
ok('teacher: no route listed twice', dups(paths(t)).length === 0, dups(paths(t)));
ok('teacher: nine sidebar entries instead of seventeen', t.flatMap((g) => g.sections).length === 9);
ok('teacher: one Lesson reports entry (class and lesson reports merged, 25 Nov 2026)', paths(t).includes('/teacher/class-reports'));
ok('teacher: the lesson monitor is a tab beside Lesson reports for a pilot teacher only (27 Nov 2026), not a sidebar entry of its own',
  t.flatMap((g) => g.sections).find((s) => s.id === 'class-notes')?.members.some((m) => m.path === '/teacher/lesson-reports') && !paths(tNo).includes('/teacher/lesson-reports'));
ok('teacher: without the pilot flag everything else is still there', TEACHER_BEFORE.every((p) => paths(tNo).includes(p)));

const a = nav.navGroupsFor('admin');
ok('admin: every old route is reachable', ADMIN_BEFORE.every((p) => paths(a).includes(p)), ADMIN_BEFORE.filter((p) => !paths(a).includes(p)));
ok('admin: 42 entries (Aurelia, 29 Nov 2026: the eight features that had no visible entry were added; 7 Dec 2026: Website sign-ups; 8 Dec 2026: Fix it; 9 Dec 2026: Control center; 10 Dec 2026: Lesson packs; 11-12 Dec 2026: Games, with Speaking games inside it; 21 Dec 2026: LLM models), no route listed twice', nav.allMembers(a).length === 42 && dups(paths(a)).length === 0, dups(paths(a)));
// Compact grouped admin menu (owner, 13 Dec 2026: shorten the 41-entry admin sidebar using SectionTabs,
// matching the teacher menu). Home sits above 5 concise headings (17 sidebar entries total, all 41 destinations kept).
ok('admin: Home first, without a heading', a[0].label === undefined && a[0].sections.length === 1 && a[0].sections[0].label === 'Home');
ok('admin: five concise headings', JSON.stringify(a.filter((g) => g.label).map((g) => g.label)) === JSON.stringify(['People', 'Classes & lessons', 'Materials & desk', 'Money', 'System']));
ok('admin: compact sidebar (<= 18 entries, no heading over 4 entries)', a.flatMap((g) => g.sections).length <= 18 && a.every((g) => g.sections.length <= 4), a.map((g) => [g.id, g.sections.length]));
ok('admin: the lesson-monitor tools are under one heading', ['/teacher/class-reports', '/teacher/recorder', '/teacher/speakers', '/admin?tab=voices', '/admin?tab=audit-clips']
  .every((p) => nav.groupOfPath(a, ...(p.includes('?') ? [p.split('?')[0], '?' + p.split('?')[1]] : [p]))?.id === 'classes'));
ok('admin: labels in sentence case (no second capital word)', nav.allMembers(a).every((m) => !/\s(?!AI\b|TV\b)[A-Z]/.test(m.label)), nav.allMembers(a).map((m) => m.label).filter((l) => /\s(?!AI\b|TV\b)[A-Z]/.test(l)));
ok('admin: Home stays lit on /admin with other parameters, not on another tab', nav.sectionOfPath(a, '/admin', '?x=1')?.label === 'Home' &&
  nav.sectionOfPath(a, '/admin', '?tab=overview')?.label === 'Home' && nav.sectionOfPath(a, '/admin', '?tab=finance&x=1')?.label === 'Finance & tuition');
ok('admin: a detail page lights its list', nav.sectionOfPath(a, '/students/abc')?.label === 'Students & families' && nav.sectionOfPath(a, '/admin/classes/abc')?.label === 'Classes & schedule' &&
  nav.sectionOfPath(a, '/teachers', '?tab=assistants')?.label === 'Teachers');
ok('teacher: every Assignments tab lights Assignments', nav.sectionOfPath(t, '/teacher/assignments', '?tab=grade')?.id === 'assignments');
ok('admin: recorder stays single-page (no tab strip above a live recording)', a.flatMap((g) => g.sections).find((s) => s.id === '/teacher/recorder')?.members.length === 1);
ok('other roles get no menu', nav.navGroupsFor('student').length === 0 && nav.navGroupsFor(null).length === 0);

const sec = (p, s = '') => nav.sectionOfPath(t, p, s)?.id;
ok('sectionOfPath: attendance is in schedule & attendance', sec('/teacher/attendance') === 'schedule-attendance' && sec('/schedule') === 'schedule-attendance');
ok('sectionOfPath: each member finds its section', sec('/teacher/exam-reports') === 'class-notes' && sec('/teacher/class-reports') === 'class-notes' &&
  sec('/teacher/vocabulary-audit') === 'student-work' && sec('/teacher/books') === 'materials' && sec('/teacher/resources') === 'materials');
ok('sectionOfPath: a stray query on a plain path is not a match, an unknown page has no section', sec('/teacher/language-support', '?x=1') === undefined && sec('/nowhere') === undefined);
// C1 (R5-LI-AUTH Major 4): pages that keep a filter or a class in the address stay lit with it.
ok('sectionOfPath: a page that reads its own query stays in its section', sec('/teacher/journal', '?class=c1') === 'class-notes' &&
  sec('/teacher/class-reports', '?q=x') === 'class-notes' && sec('/teacher/resources', '?class=c1') === 'materials' && sec('/teacher/books', '?view=decks&class=c1') === 'materials');
ok('materials: the decks come first and open the section; Resources and Language support follow, then one Games entry (12 Dec 2026: Speaking games is inside Games)', t[0].sections.find((s) => s.id === 'materials').members.map((m) => m.path).join() === '/teacher/books,/teacher/resources,/teacher/language-support,/teacher/arcade' && nav.sectionEntry(t[0].sections.find((s) => s.id === 'materials')) === '/teacher/books' && a.flatMap((g) => g.sections).some((s) => s.label === 'Teaching materials' && s.members[0].path === '/teacher/books' && s.members[0].label === 'Lesson decks & books'));
ok('palette: Lesson decks and Class book shortcuts for a teacher', nav.PALETTE_SHORTCUTS.teacher.some((m) => m.path === '/teacher/books?view=decks') && nav.PALETTE_SHORTCUTS.teacher.some((m) => m.path === '/teacher/books?view=book'));
ok('admin ?tab= paths match page and query', nav.sectionOfPath(a, '/admin', '?tab=finance')?.label === 'Finance & tuition' && nav.sectionOfPath(a, '/admin')?.label === 'Home');
ok('groupOfPath finds the heading holding the page', nav.groupOfPath(a, '/admin', '?tab=payroll')?.id === 'money' && nav.groupOfPath(a, '/teachers')?.id === 'people');

// The Layout, tab strip and palette use the definition rather than a list of their own.
const src = (p) => readFileSync(resolve(repo, p), 'utf8');
ok('Layout reads navGroupsFor and renders SectionTabs', /navGroupsFor\(/.test(src('src/components/Layout.tsx')) && /<SectionTabs/.test(src('src/components/Layout.tsx')));
ok('CommandPalette lists pages from the definition', /allMembers\(navGroupsFor/.test(src('src/components/CommandPalette.tsx')));

// R9-FAMILY Major 2: the family phone bar holds five items in 390 px, so each label is ONE short word
// (DESIGN_SYSTEM s.15). "Class reports / Báo cáo buổi học" wrapped to four lines and lifted its icon.
{
  const words = src('src/lib/copy/navigation.ts');
  const entry = (k) => {
    const m = words.match(new RegExp(`"${k.replace(/\./g, '\\.')}": \\{ en: "([^"]+)", vi: "([^"]+)"`));
    return m ? { en: m[1], vi: m[2] } : null;
  };
  const bar = nav.FAMILY_NAV.filter((i) => i.place === 'bar');
  for (const i of bar) {
    const w = entry(i.barCopy ?? i.copy);
    ok(`family bar "${i.id}": one short English word (${w && w.en})`, !!w && !/\s/.test(w.en) && w.en.length <= 9);
    ok(`family bar "${i.id}": at most two Vietnamese words (${w && w.vi})`, !!w && w.vi.split(/\s+/).length <= 2);
  }
  ok('Reports keeps its long name off the bar', nav.FAMILY_NAV.find((i) => i.id === 'reports')?.copy === 'family.reports' && !!entry('family.reports') && entry('family.reports').en === 'Class reports');
  const fn = src('src/components/family/FamilyNav.tsx');
  ok('the phone bar reads barCopy first', /<NavText k=\{item\.barCopy \?\? item\.copy\} \/>/.test(fn));
  ok('bar items anchor to the top (a wrapped label cannot lift an icon)', !/flex-1 flex-col items-center justify-center gap-1 px-1 pb-2 pt-3/.test(fn));
}

console.log(`\nnav-sections: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
