/**
 * Words for the Defend My Level page (docs/EXPERIENCE_DESIGN_BRIEF.md G4, J2). Vietnamese is a draft until a
 * Vietnamese speaker has read it. English lines already on the page stay as they are in the page itself; these
 * are the new words: the Seal after the last stage, and the Vietnamese shown beneath key labels.
 */
import type { CopyEntry } from "@/lib/copy/student";

export const studentDefendCopy = {
  "defend.sealSent": { en: "Sent to your teacher", vi: "Đã gửi cho thầy cô", draft: true },
  "defend.title": { en: "Defend my level", vi: "Bảo vệ cấp độ", draft: true },
  "defend.intro": {
    en: "Prove your English level in an adaptive challenge — the questions adjust to how well you do.",
    vi: "Cho thấy trình độ tiếng Anh của con qua thử thách thích ứng — câu hỏi thay đổi theo bài làm của con.",
    draft: true,
  },
  "defend.stage": { en: "Stage {n} of {total}", vi: "Chặng {n} trên {total}", draft: true },
  "defend.answered": { en: "{n}/{total} answered", vi: "Đã trả lời {n}/{total}", draft: true },
  "defend.submitStage": { en: "Submit stage", vi: "Nộp chặng này", draft: true },
  "defend.finish": { en: "Finish & send to my teacher", vi: "Hoàn thành và gửi cho thầy cô", draft: true },
  "defend.openTitle": { en: "You can defend {level} now", vi: "Con có thể bảo vệ cấp độ {level} ngay bây giờ", draft: true },
  "defend.openHelp": {
    en: "The questions get harder or easier as you go, and at the end there are two small writing tasks. Take your time - about 30 minutes.",
    vi: "Câu hỏi khó hơn hoặc dễ hơn theo bài làm của con, cuối bài có hai bài viết ngắn. Con cứ từ từ - khoảng 30 phút.",
    draft: true,
  },
  // The adaptive test (5 Dec 2026): one question at a time, listening by the device's voice, then writing.
  "defend.cat.question": { en: "Question {n}", vi: "Câu {n}", draft: true },
  "defend.cat.howTo": {
    en: "Choose one answer and press Next. You can't go back. The test stops by itself when it knows your level - usually after 15 to 30 questions. Some questions are hard for everyone: just do your best.",
    vi: "Con chọn một đáp án rồi bấm Tiếp. Con không quay lại được. Bài sẽ tự dừng khi biết trình độ của con - thường sau 15 đến 30 câu. Có câu khó với tất cả mọi người: con cứ làm hết sức nhé.",
    draft: true,
  },
  "defend.cat.next": { en: "Next", vi: "Tiếp", draft: true },
  "defend.cat.listen": { en: "Listen", vi: "Nghe", draft: true },
  "defend.cat.listenAgain": { en: "Listen again ({n} left)", vi: "Nghe lại (còn {n} lần)", draft: true },
  "defend.cat.listenUsed": { en: "You have listened twice", vi: "Con đã nghe hai lần", draft: true },
  "defend.cat.playing": { en: "Playing…", vi: "Đang phát…", draft: true },
  "defend.cat.audioFailed": {
    en: "The sound couldn't load. Check the internet and press Listen again.",
    vi: "Chưa tải được âm thanh. Con hãy kiểm tra mạng rồi bấm Nghe lại.",
    draft: true,
  },
  "defend.cat.listenFirst": { en: "Press Listen, then choose your answer.", vi: "Con bấm Nghe, rồi chọn đáp án.", draft: true },
  "defend.cat.noSpeech": {
    en: "This device can't play the listening. Use a computer or tablet with sound, or ask your teacher.",
    vi: "Máy này không phát được phần nghe. Con hãy dùng máy tính hoặc máy tính bảng có loa, hoặc hỏi cô/thầy.",
    draft: true,
  },
  "defend.cat.writingTitle": { en: "Last part: writing", vi: "Phần cuối: viết", draft: true },
  "defend.cat.writingHow": {
    en: "Write your answers in English, then send them to your teacher. Try to write about the number of words asked.",
    vi: "Con viết câu trả lời bằng tiếng Anh rồi gửi cho cô/thầy. Con cố gắng viết khoảng số từ được yêu cầu.",
    draft: true,
  },
  "defend.cat.words": { en: "{n} words", vi: "{n} từ", draft: true },
  "defend.cat.wordsTarget": { en: "about {n} words", vi: "khoảng {n} từ", draft: true },
  "defend.cat.answered": { en: "Questions answered", vi: "Số câu đã trả lời", draft: true },
  "defend.cat.answerFailed": { en: "Your answer didn't send", vi: "Câu trả lời chưa gửi được", draft: true },
  "defend.start": { en: "Start my defence", vi: "Bắt đầu bảo vệ cấp độ", draft: true },
  "defend.evidence": { en: "My evidence", vi: "Bằng chứng của con", draft: true },
  // Aurelia STU-PAGES-R2 (ruling 6): the hero when no level is on record yet but one is being defended.
  "defend.heroDefending": { en: "Level you're defending", vi: "Cấp độ con đang bảo vệ", draft: true },
  "defend.heroSet": { en: "Your teacher chose this level for you to defend.", vi: "Cô/thầy đã chọn cấp độ này để con bảo vệ.", draft: true },
  "defend.heroOpen": { en: "Your teacher has opened the defence. You can start it below.", vi: "Cô/thầy đã mở phần bảo vệ. Con có thể bắt đầu ở bên dưới.", draft: true },
  "defend.heroTest": { en: "Your defence test is waiting for you below.", vi: "Bài kiểm tra bảo vệ đang chờ con ở bên dưới.", draft: true },
  "defend.heroNotOpen": { en: "Your teacher hasn't opened the defence yet.", vi: "Cô/thầy chưa mở phần bảo vệ.", draft: true },
  "defend.heroSent": { en: "Your test is with your teacher.", vi: "Bài của con đang được cô/thầy xem.", draft: true },
  "defend.standing": { en: "Where your defence stands", vi: "Phần bảo vệ của con đến đâu rồi", draft: true },

  // Aurelia STU-PAGES-R3 (ruling M2): every sentence a child must read or act on, with its Vietnamese draft.
  // m4: the hero's state when the teacher has reviewed the test but no level is on record.
  "defend.heroReviewed": { en: "Your teacher has reviewed your test.", vi: "Cô/thầy đã xem bài kiểm tra của con.", draft: true },
  // where the level on record came from
  "defend.src.manual": { en: "set by your teacher", vi: "do cô/thầy đặt cho con", draft: true },
  "defend.src.level_defense_test": { en: "from your defence test, checked by your teacher", vi: "từ bài kiểm tra bảo vệ của con, đã được cô/thầy kiểm tra", draft: true },
  "defend.src.diagnostic_test": { en: "from your diagnostic test, checked by your teacher", vi: "từ bài kiểm tra đầu vào của con, đã được cô/thầy kiểm tra", draft: true },
  "defend.src.student_report": { en: "from your progress report, checked by your teacher", vi: "từ báo cáo tiến bộ của con, đã được cô/thầy kiểm tra", draft: true },
  "defend.src.exam_report": { en: "from your exam, checked by your teacher", vi: "từ bài thi của con, đã được cô/thầy kiểm tra", draft: true },
  "defend.src.other": { en: "checked by your teacher", vi: "đã được cô/thầy kiểm tra", draft: true },
  // the section about the level being defended
  "defend.defendingLevel": { en: "Level you're defending: {level}", vi: "Cấp độ con đang bảo vệ: {level}", draft: true },
  "defend.st.reviewedLevel": { en: "Your teacher reviewed your test: your level is {level}.", vi: "Cô/thầy đã xem bài của con: cấp độ của con là {level}.", draft: true },
  "defend.st.reviewed": { en: "Your teacher has reviewed your test.", vi: "Cô/thầy đã xem bài kiểm tra của con.", draft: true },
  "defend.st.set": { en: "Your teacher set your level: {level}.", vi: "Cô/thầy đã đặt cấp độ cho con: {level}.", draft: true },
  "defend.st.submitted": { en: "Test sent. Your teacher will review it.", vi: "Đã gửi bài. Cô/thầy sẽ xem bài của con.", draft: true },
  "defend.st.assigned": { en: "A defence test is waiting for you below.", vi: "Bài kiểm tra bảo vệ đang chờ con ở bên dưới.", draft: true },
  "defend.st.prove": { en: "Show what you can do to prove it.", vi: "Hãy cho thấy con làm được những gì nhé.", draft: true },
  "defend.reviewedBadge": { en: "Reviewed by your teacher", vi: "Cô/thầy đã xem", draft: true },
  // the active test
  "defend.howTo": { en: "Read carefully and answer every question. The next stage adapts to how you do here.", vi: "Con đọc kỹ và trả lời tất cả câu hỏi. Chặng sau sẽ thay đổi theo bài làm của con ở chặng này.", draft: true },
  "defend.howToLast": { en: "Read carefully and answer every question. This is the last stage.", vi: "Con đọc kỹ và trả lời tất cả câu hỏi. Đây là chặng cuối cùng.", draft: true },
  "defend.writing": { en: "Writing {n}", vi: "Bài viết {n}", draft: true },
  "defend.writePlaceholder": { en: "Write your answer in English…", vi: "Viết câu trả lời bằng tiếng Anh…", draft: true },
  "defend.sending": { en: "Sending your test…", vi: "Đang gửi bài của con…", draft: true },
  "defend.preparingNext": { en: "Preparing the next stage…", vi: "Đang chuẩn bị chặng tiếp theo…", draft: true },
  "defend.preparing": { en: "Preparing your test…", vi: "Đang chuẩn bị bài kiểm tra…", draft: true },
  // after the test
  "defend.res.defended": { en: "You defended {level}", vi: "Con đã bảo vệ được cấp độ {level}", draft: true },
  "defend.res.review": { en: "Your teacher's review: {level}", vi: "Cô/thầy đã xem bài: {level}", draft: true },
  "defend.res.reviewed": { en: "Reviewed by your teacher", vi: "Cô/thầy đã xem bài", draft: true },
  "defend.res.sent": { en: "Test sent to your teacher", vi: "Đã gửi bài cho cô/thầy", draft: true },
  "defend.res.defendedBody": { en: "Your teacher looked at your test and everything you have done, and confirmed {level}.", vi: "Cô/thầy đã xem bài kiểm tra và mọi việc con đã làm, và xác nhận cấp độ {level}.", draft: true },
  "defend.res.notYetBody": { en: "Your teacher looked at your test and everything you have done, and confirmed {level}. Keep going - you can defend {claimed} again later.", vi: "Cô/thầy đã xem bài kiểm tra và mọi việc con đã làm, và xác nhận cấp độ {level}. Con cứ tiếp tục nhé - sau này con có thể bảo vệ cấp độ {claimed} lần nữa.", draft: true },
  "defend.res.waitingBody": { en: "Your teacher now looks at your test together with all your evidence below. Your level shows at the top of this page once they have.", vi: "Cô/thầy sẽ xem bài kiểm tra cùng với tất cả bằng chứng của con ở dưới. Khi xem xong, cấp độ của con sẽ hiện ở đầu trang này.", draft: true },
  "defend.res.setBody": { en: "Your teacher set your level: {level}.", vi: "Cô/thầy đã đặt cấp độ cho con: {level}.", draft: true },
  "defend.res.lookedBody": { en: "Your teacher has looked at your test.", vi: "Cô/thầy đã xem bài kiểm tra của con.", draft: true },
  "defend.res.stage": { en: "Stage {n}", vi: "Chặng {n}", draft: true },
  "defend.res.right": { en: "{n} of {total} right", vi: "Đúng {n} trên {total} câu", draft: true },
  "defend.res.writing": { en: "{n} writing tasks, {words} words", vi: "{n} bài viết, {words} từ", draft: true },
  "defend.res.writingOne": { en: "1 writing task, {words} words", vi: "1 bài viết, {words} từ", draft: true },
  // evidence
  "defend.evidenceBody": { en: "Everything you have learnt and done at HEC, and your test certificates. Your teacher looks at all of it together with your defence test.", vi: "Mọi điều con đã học và làm ở HEC, cùng các chứng chỉ của con. Cô/thầy xem tất cả cùng với bài kiểm tra bảo vệ của con.", draft: true },
  // toasts
  "defend.toast.ready": { en: "Your defence test is ready. Good luck.", vi: "Bài kiểm tra bảo vệ đã sẵn sàng. Chúc con làm bài tốt.", draft: true },
  "defend.toast.startFailed": { en: "Couldn't start the test", vi: "Chưa bắt đầu được bài kiểm tra", draft: true },
  "defend.toast.sent": { en: "Test sent. Your teacher will review it.", vi: "Đã gửi bài. Cô/thầy sẽ xem bài của con.", draft: true },
  "defend.toast.stageDone": { en: "Stage done. The next stage is ready.", vi: "Xong chặng này. Chặng tiếp theo đã sẵn sàng.", draft: true },
  "defend.toast.sendFailed": { en: "Couldn't send", vi: "Chưa gửi được", draft: true },
  // C2 STU (R5 m11): the toasts say what to do, never the server's own words
  "defend.toast.tryAgain": { en: "Check the internet and try again.", vi: "Con hãy kiểm tra kết nối mạng và thử lại.", draft: true },
  "defend.toast.stuck": { en: "Your answers are saved on this device. Reload the page (F5) and press the button again.", vi: "Bài làm của con vẫn được lưu trên máy này. Hãy tải lại trang (F5) rồi bấm nút lần nữa.", draft: true },
  "defend.toast.signedOut": { en: "You were signed out. Your answers are saved on this device: sign in again and come back to this page.", vi: "Con đã bị đăng xuất. Bài làm vẫn được lưu trên máy này: hãy đăng nhập lại rồi quay lại trang này.", draft: true },
  "defend.toast.missing": { en: "Answer every question first: {n} left.", vi: "Con hãy trả lời hết các câu trước: còn {n} câu.", draft: true },
  // C3 STU (R6 N4, code review): the function's own refusals a child can meet, each in the school's words with what to
  // do (trying again would only be refused again)
  "defend.fail.notOpen": { en: "Your teacher has not opened your defence yet. Ask your teacher, then come back to this page.", vi: "Cô/thầy chưa mở phần bảo vệ cấp độ cho con. Con hãy hỏi cô/thầy rồi quay lại trang này.", draft: true },
  "defend.fail.activeTest": { en: "You already have a test to finish. Reload the page (F5) to see it.", vi: "Con đang có một bài kiểm tra chưa làm xong. Hãy tải lại trang (F5) để thấy bài.", draft: true },
  "defend.fail.preparing": { en: "Your test is already being prepared. Wait a moment, then reload the page (F5).", vi: "Bài kiểm tra của con đang được chuẩn bị. Đợi một lát rồi tải lại trang (F5).", draft: true },
  "defend.fail.graded": { en: "This test was already sent and marked. Reload the page (F5) to see where you are.", vi: "Bài này đã được gửi và chấm rồi. Hãy tải lại trang (F5) để xem con đang ở đâu.", draft: true },
} satisfies Record<string, CopyEntry>;

export type StudentDefendKey = keyof typeof studentDefendCopy;
