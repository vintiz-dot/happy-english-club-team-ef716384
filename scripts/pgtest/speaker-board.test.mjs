// Who's speaking, on the recorder screen (23 Nov 2026, owner): the teacher
// taps a child when they start speaking and again when they stop; two or more
// at once is a conversation / dialogue; only the children marked present are
// listed. src/lib/speakerMarks.ts holds the rules; this suite holds them:
//   1. tap toggles one child on and off; several together is a conversation;
//      teacher / chorus are exclusive; the last child off is "nobody".
//   2. the label says "Conversation: A + B" for two or more, "A speaking" for one.
//   3. present children only (Present / Late), everyone when no register is read.
//   4. the recorder screen embeds the board; the old one-shot name chips are gone;
//      both recording banners are the small ones.
//   5. (1 Dec 2026, lesson highlights) the strip on the recording bar: keyToTile,
//      keys ignored while typing / in a modal / with Ctrl-Alt-Meta, the star is
//      hidden while its table is missing, full screen starts collapsed, and the
//      strip never touches the recorder.
import { transform } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..');
const read = (...p) => readFileSync(join(repo, ...p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, value, extra) => {
  console.log(`  ${value ? 'PASS' : 'FAIL'} ${name}${!value && extra !== undefined ? `  -- ${JSON.stringify(extra).slice(0, 400)}` : ''}`);
  value ? pass++ : fail++;
};

const lib = read('src', 'lib', 'speakerMarks.ts');
ok('speakerMarks.ts imports nothing', !/^\s*import\s/m.test(lib));
const out = join(mkdtempSync(join(tmpdir(), 'speaker-board-')), 'speakerMarks.mjs');
writeFileSync(out, (await transform(lib, { loader: 'ts', format: 'esm' })).code);
const S = await import(pathToFileURL(out).href);

console.log('\n1. tapping');
{
  let s = S.NOBODY;
  s = S.tap(s, { kind: 'student', id: 'a' });
  ok('one child tapped: that child speaks', s.kind === 'student' && s.studentIds.join() === 'a' && !S.isConversation(s));
  s = S.tap(s, { kind: 'student', id: 'b' });
  ok('a second child tapped: both, a conversation', s.studentIds.join() === 'a,b' && S.isConversation(s));
  s = S.tap(s, { kind: 'student', id: 'c' });
  ok('three: still a conversation', S.isConversation(s) && s.studentIds.length === 3);
  s = S.tap(s, { kind: 'student', id: 'a' });
  ok('tapping a speaking child again stops only that child', s.studentIds.join() === 'b,c');
  s = S.tap(S.tap(s, { kind: 'student', id: 'b' }), { kind: 'student', id: 'c' });
  ok('the last child off: nobody', s.kind === 'stop' && s.studentIds.length === 0);
  const t = S.tap({ kind: 'student', studentIds: ['a', 'b'] }, { kind: 'teacher' });
  ok('the teacher tile ends the children\'s turn', t.kind === 'teacher' && t.studentIds.length === 0 && !S.isConversation(t));
  ok('a mark row with two children reads as a conversation', S.isConversation({ kind: 'student', student_ids: ['x', 'y'] }) && !S.isConversation({ kind: 'student', student_ids: ['x'] }));
}

console.log('\n1b. quicker taps (24 Nov 2026): a tap replaces, a hold adds');
{
  let s = S.tapOne(S.NOBODY, { kind: 'student', id: 'a' });
  ok('a tap: that child speaks', s.kind === 'student' && s.studentIds.join() === 'a');
  s = S.tapOne(s, { kind: 'student', id: 'b' });
  ok('the next child\'s tap ends the last one\'s turn (no tapping off)', s.studentIds.join() === 'b' && !S.isConversation(s));
  s = S.tap(s, { kind: 'student', id: 'c' });
  ok('a hold adds a second child: a conversation', s.studentIds.join() === 'b,c' && S.isConversation(s));
  s = S.tapOne(s, { kind: 'student', id: 'c' });
  ok('tapping a speaking child in a conversation stops only that child', s.studentIds.join() === 'b');
  s = S.tapOne(s, { kind: 'student', id: 'b' });
  ok('tapping the one speaking child stops them: nobody', s.kind === 'stop');
  ok('the teacher and chorus tiles behave as before', S.tapOne(S.NOBODY, { kind: 'chorus' }).kind === 'chorus');
  const panel = read('src', 'components', 'speakers', 'SpeakerTapPanel.tsx');
  ok('the board: a plain tap is tapOne, a long press is tap', /onClick=\{\(\) => void send\(tapOne\(state, \{ kind: "student"/.test(panel) && /onLongPress=\{\(\) => void send\(tap\(state, \{ kind: "student"/.test(panel));
}

console.log('\n2. the label');
{
  const names = { a: 'An', b: 'Binh' };
  const nm = (id) => names[id];
  ok('two: Conversation: An + Binh', S.speakingLabel({ kind: 'student', studentIds: ['a', 'b'] }, nm) === 'Conversation: An + Binh');
  ok('one: An speaking', S.speakingLabel({ kind: 'student', studentIds: ['a'] }, nm) === 'An speaking');
  ok('nobody / teacher / chorus', S.speakingLabel(S.NOBODY, nm) === 'Nobody marked' && S.speakingLabel({ kind: 'teacher', studentIds: [] }, nm) === 'Teacher speaking' && /chorus/.test(S.speakingLabel({ kind: 'chorus', studentIds: [] }, nm)));
}

console.log('\n3. present children only');
{
  const roster = [{ student_id: 'a' }, { student_id: 'b' }, { student_id: 'c' }, { student_id: 'd' }];
  const reg = [{ student_id: 'a', status: 'Present' }, { student_id: 'b', status: 'Absent' }, { student_id: 'c', status: 'Late' }, { student_id: 'd', status: 'Excused' }];
  ok('Present and Late are listed; Absent and Excused are not', S.presentChildren(roster, reg).map((k) => k.student_id).join() === 'a,c');
  ok('no register read: everyone enrolled', S.presentChildren(roster, null).length === 4 && S.presentChildren(roster, []).length === 4);
}

console.log('\n4. the screens');
{
  const daily = read('src', 'components', 'recorder', 'DailyRecorder.tsx');
  ok('the recorder screen embeds the board for its lesson', /<SpeakerTapPanel sessionId=\{lesson\.sessionId\} embedded \/>/.test(daily));
  ok('the one-shot name chips are gone', !/Tap a child's name when they speak/.test(daily));
  const panel = read('src', 'components', 'speakers', 'SpeakerTapPanel.tsx');
  // The reads and writes moved into useSpeakerMarks (shared with the strip on the recording bar); the board uses it.
  const hook = read('src', 'hooks', 'useSpeakerMarks.ts');
  ok('the board uses the shared hook', /useSpeakerMarks\(sessionId\)/.test(panel));
  ok('the board lists the present children (presentChildren over the register)', /presentChildren\(roster\.data/.test(hook) && /from\("attendance"\)/.test(hook));
  ok('the board writes marks through the server-filled insert', /from\("lesson_speaker_marks"\)\.insert\(/.test(hook) && !/lesson_speaker_marks/.test(panel.replace(/\/\*[\s\S]*?\*\//g, '')));
  const page = read('src', 'pages', 'LessonSpeakers.tsx');
  ok('the TA phone page uses the same board', /<SpeakerTapPanel sessionId=\{sessionId\} \/>/.test(page));
  const bar = read('src', 'components', 'recorder', 'RecordingBar.tsx');
  ok('recording bar is the small one', /py-1/.test(bar) && /text-sm font-semibold/.test(bar) && !/text-lg/.test(bar));
  const session = read('src', 'components', 'recorder', 'session.ts');
  ok('floating bar is the small one', /px-3 py-1/.test(session) && /h-8 rounded-md px-3 text-sm/.test(session) && !/min-h-11 rounded-md px-4/.test(session));
}

console.log('\n5. the strip on the recording bar (1 Dec 2026)');
{
  const kids = ['k1', 'k2', 'k3'];
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok('keyToTile: 1-9 are the children in order', eq(S.keyToTile('1', kids), { kind: 'student', id: 'k1' }) && eq(S.keyToTile('3', kids), { kind: 'student', id: 'k3' }));
  ok('keyToTile: a number with no child on it is nothing', S.keyToTile('4', kids) === null && S.keyToTile('9', kids) === null && S.keyToTile('1', []) === null);
  ok('keyToTile: T teacher, E everyone, 0 nobody, S star, Z undo (either case)',
    S.keyToTile('t', kids).kind === 'teacher' && S.keyToTile('T', kids).kind === 'teacher' && S.keyToTile('e', kids).kind === 'chorus'
    && S.keyToTile('0', kids).kind === 'stop' && S.keyToTile('s', kids).kind === 'star' && S.keyToTile('S', kids).kind === 'star' && S.keyToTile('z', kids).kind === 'undo');
  ok('keyToTile: the deck player\'s keys are not ours (arrows, Space, PageUp/Down, Escape, N)',
    ['ArrowRight', 'ArrowLeft', ' ', 'PageDown', 'PageUp', 'Escape', 'n', 'N', 'Enter', 'Tab'].every((k) => S.keyToTile(k, kids) === null));
  const el = (tagName, extra = {}) => ({ tagName, isContentEditable: false, getAttribute: (n) => extra[n] ?? null, ...extra.props });
  ok('keys ignored while typing: input, textarea, select', ['INPUT', 'input', 'TEXTAREA', 'SELECT'].every((t) => S.keyIgnored({ target: el(t) }, false)));
  ok('keys ignored in a contenteditable (property or attribute) and in a textbox role',
    S.keyIgnored({ target: { tagName: 'DIV', isContentEditable: true } }, false) && S.keyIgnored({ target: el('DIV', { contenteditable: 'true' }) }, false)
    && S.keyIgnored({ target: el('DIV', { contenteditable: '' }) }, false) && S.keyIgnored({ target: el('DIV', { role: 'textbox' }) }, false));
  ok('contenteditable="false" is not typing', !S.keyIgnored({ target: el('DIV', { contenteditable: 'false' }) }, false));
  ok('keys ignored while a modal dialog is open', S.keyIgnored({ target: el('BODY') }, true));
  ok('keys ignored with Ctrl, Alt or Meta, on auto-repeat and while composing',
    S.keyIgnored({ ctrlKey: true, target: el('BODY') }, false) && S.keyIgnored({ altKey: true }, false) && S.keyIgnored({ metaKey: true }, false)
    && S.keyIgnored({ repeat: true }, false) && S.keyIgnored({ isComposing: true }, false));
  ok('a plain key on the page (a button, the body, nothing) is ours', !S.keyIgnored({ target: el('BUTTON') }, false) && !S.keyIgnored({ target: el('BODY') }, false) && !S.keyIgnored({}, false));

  ok('the star is hidden while its table is missing: 42P01, PGRST205, schema cache',
    S.highlightsMissing({ code: '42P01' }) && S.highlightsMissing({ code: 'PGRST205' })
    && S.highlightsMissing({ message: 'Could not find the table \'public.lesson_highlight_marks\' in the schema cache' })
    && S.highlightsMissing({ message: 'relation "public.lesson_highlight_runs" does not exist' }));
  ok('...but no other error hides it (RLS, offline, a bad child) and no error leaves it shown', !S.highlightsMissing({ code: '42501', message: 'permission denied' }) && !S.highlightsMissing({ message: 'Only children enrolled in this class on the lesson\'s date can be starred' }) && !S.highlightsMissing(null));

  ok('full screen starts collapsed (D5), whatever was stored', S.stripStartsOpen(true, true) === false && S.stripStartsOpen(false, true) === false);
  ok('outside full screen the last choice is kept; unknown = collapsed', S.stripStartsOpen(true, false) === true && S.stripStartsOpen(false, false) === false && S.stripStartsOpen(null, false) === false);
  ok('the hold is the board\'s 450 ms', S.LONG_PRESS_MS === 450);

  // 1: the star's time is the PRESS, not the pick (who was it? can wait 5 s; the server stamps `at` at the insert)
  const pressedAt = '2026-12-01T10:00:00.000Z';
  const r1 = S.starRow('sess-1', ['kid-a'], pressedAt);
  ok('starRow: the press time is client_at, the pick goes in student_ids, nothing else', eq(r1, { session_id: 'sess-1', client_at: pressedAt, student_ids: ['kid-a'] }));
  ok('starRow: no pick = no student_ids (whoever the speaker marks say)', eq(S.starRow('sess-1', [], pressedAt), { session_id: 'sess-1', client_at: pressedAt }) && !('student_ids' in S.starRow('sess-1', [], pressedAt)));
  // 4: speaker keys and Z wait while a write is going; the star is its own path
  ok('keys that mark or undo wait for the last write; the star does not',
    ['student', 'teacher', 'chorus', 'stop', 'undo'].every((k) => S.keyWaitsForIdle({ kind: k, id: 'x' })) && S.keyWaitsForIdle({ kind: 'star' }) === false);

  const strip = read('src', 'components', 'speakers', 'SpeakerBarStrip.tsx');
  const code = strip.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const boot = read('src', 'components', 'recorder', 'RecorderBoot.tsx');
  ok('the strip never calls a recorder API (no session / engine / controller import, no stop, startNow, arm)',
    !/components\/recorder|lib\/recorder|\.\/session|\.\/engine/.test(code.replace(/\/\/ eslint[^\n]*/g, '')) && !/\b(startNow|startRecordingNow|armTick|allowSound|rec\.stop|\.arm\()/.test(code));
  ok('the star writes only the lesson, the picked children and the press time (the server fills the rest)',
    /from\("lesson_highlight_marks"\)\.insert\(row\)/.test(code) && /starRow\(sessionId, ids, pressedAt\)/.test(code)
    && !/class_id|made_by|offset_ms|recording_id/.test(code));
  ok('the star\'s undo deletes that row by its id', /from\("lesson_highlight_marks"\)\.delete\(\)\.eq\("id", id\)/.test(code));
  ok('the star waits for its table (a probe hides it), and a missing table on insert hides it', /highlight-star-probe/.test(code) && /probe\.data\?\.ok === true/.test(code) && /setGone\(true\)/.test(code));
  ok('the probe hides the star ONLY for a missing table: no throw on offline / 5xx / timeout',
    /ok: !highlightsMissing\(error\)/.test(code) && /catch \{ return \{ ok: true \}; \}/.test(code) && !/throw new Error\(error\.message\)/.test(code.slice(code.indexOf('highlight-star-probe'), code.indexOf('const starOk'))));
  ok('keys are opt-in: the listener exists only while Keys is on, and goes through keyIgnored', /if \(!keysOn/.test(code) && /keyIgnored\(e, modalOpen\(\)\)/.test(code));
  ok('the modal test does not match the deck player (role=dialog without aria-modal / data-state)', /\[role="dialog"\]\[data-state="open"\]/.test(code) && !/'\[role="dialog"\]'/.test(code));
  ok('localStorage holds booleans only, under the user id', /PREFS \+ userId/.test(code) && /open: p\.open === true, keys: p\.keys === true/.test(code) && !/full_name|name:/.test(code.slice(code.indexOf('const PREFS'), code.indexOf('function modalOpen'))));
  ok('"Highlights ready": polled every 30 s for 20 minutes, only for the stopped lesson, linked to the review page',
    /WATCH_MS = 20 \* 60_000/.test(code) && /30_000/.test(code) && /lesson_highlight_runs/.test(code) && /eq\("status", "draft"\)/.test(code) && /\/teacher\/lesson-highlights\/\$\{sessionId\}/.test(code));
  ok('the press time is taken when the star is pressed and sent whatever the pick time (onStar records it, saveStar reads it)',
    /pressed\.current = new Date\(\)\.toISOString\(\)/.test(code) && /const pressedAt = pressed\.current \?\? new Date\(\)\.toISOString\(\)/.test(code) && /pressed\.current = null/.test(code));
  ok('a star waiting for a pick is saved (no child, press time) when the strip unmounts',
    /useEffect\(\(\) => \(\) => \{[\s\S]*?if \(pressed\.current\) void saveRef\.current\(\[\]\);[\s\S]*?\}, \[\]\)/.test(code) && /saveRef\.current = saveStar/.test(code));
  ok('keys and chips write one at a time: the busy guard covers every mark, long press and mark undo, and Z needs an own mark',
    /keyWaitsForIdle\(a\) && \(busy \|\| sending\.current\)/.test(code) && /const guarded = useCallback/.test(code) && /if \(!sm\.canUndo\) return;/.test(code) && /guarded\(async \(\) => \{ last\.current = \{ kind: "mark" \}; await send\(tap\(/.test(code));
  ok('"Highlights ready" goes inside the full-screen element when there is one, and stops asking once dismissed',
    /useFullscreenContainer\(\)/.test(code) && /createPortal\(line, fsContainer \?\? document\.body\)/.test(code) && /enabled: !over && !dismissed/.test(code));
  const hook = read('src', 'hooks', 'useSpeakerMarks.ts');
  ok('Undo takes back only the marks THIS device inserted (never a TA phone\'s), and is disabled when there is none',
    /\.insert\(\{[\s\S]*?\}\)\.select\("id"\)/.test(hook) && /own\.current\.push\(id\)/.test(hook) && /delete\(\)\.eq\("id", id\)/.test(hook) && !/eq\("id", latest\.id\)/.test(hook) && /canUndo: ownCount > 0/.test(hook)
    && /disabled=\{busy \|\| !canUndo\}/.test(read('src', 'components', 'speakers', 'SpeakerTapPanel.tsx')));
  ok('RecorderBoot renders the strip through a portal into the bar\'s host, in an error boundary that hides it',
    /createPortal\(/.test(boot) && /strip\.host/.test(boot) && /class HideOnError/.test(boot) && /getDerivedStateFromError/.test(boot) && /<HideOnError/.test(boot));
  ok('RecorderBoot loads the strip with lazyRetry (a plain lazy keeps a failed import for the whole tab)',
    /import \{ lazyRetry \} from "@\/lib\/lazyRetry"/.test(boot) && /const SpeakerBarStrip = lazyRetry\(/.test(boot) && /const HighlightsReadyLine = lazyRetry\(/.test(boot) && !/\blazy\(/.test(boot.replace(/lazyRetry\(/g, '')));
  ok('the strip and its line are shown to teachers and admins only', /role === "teacher" \|\| role === "admin"/.test(boot) && /staff && uid && strip\.host/.test(boot));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
