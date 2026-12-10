/**
 * Words for the speaking games (owner, 10 Dec 2026), English with the Vietnamese beneath.
 *
 * Every Vietnamese line is `draft: true`: written by the developer, not yet read by a Vietnamese speaker
 * (docs/VIETNAMESE_DRAFTS.md). English is short and plain: a seven-year-old reads it mid-game. Nothing here
 * compares a child with a classmate, and nothing promises a result.
 */
import type { CopyEntry } from "@/lib/copy/student";

export const speakCopy = {
  "title": { en: "Speak & Play", vi: "Nói và chơi", draft: true },
  "lead.child": { en: "Games you win with your voice. Say it out loud to score.", vi: "Trò chơi thắng bằng giọng nói. Con nói to để ghi điểm.", draft: true },
  "lead.family": { en: "Games {name} wins by speaking English out loud. About 15 minutes a day.", vi: "Trò chơi {name} thắng bằng cách nói tiếng Anh thành tiếng. Khoảng 15 phút mỗi ngày.", draft: true },
  "viDraft": { en: "The Vietnamese on this page is a draft.", vi: "Phần tiếng Việt trên trang này là bản nháp.", draft: true },

  "streak": { en: "{n} day streak", vi: "Chuỗi {n} ngày", draft: true },
  "streak.one": { en: "1 day streak", vi: "Chuỗi 1 ngày", draft: true },
  "streak.none": { en: "Start your streak today", vi: "Bắt đầu chuỗi ngày hôm nay", draft: true },
  "coins": { en: "{n} coins", vi: "{n} xu", draft: true },
  "today.left": { en: "{n} min left today", vi: "Hôm nay còn {n} phút", draft: true },
  "today.done": { en: "That is all for today. Come back tomorrow!", vi: "Hôm nay thế là đủ. Mai con quay lại nhé!", draft: true },
  "today.done.body": { en: "Fifteen minutes a day is the plan. Your streak is safe.", vi: "Mỗi ngày mười lăm phút là đủ. Chuỗi ngày của con vẫn được giữ.", draft: true },
  "points.today": { en: "Class points from games today: {n} of {max}", vi: "Điểm lớp từ trò chơi hôm nay: {n} trên {max}", draft: true },
  "said.total": { en: "{n} things said right so far", vi: "Đến nay đã nói đúng {n} câu", draft: true },
  "class.week": { en: "Your class has said {n} things right this week", vi: "Tuần này cả lớp đã nói đúng {n} câu", draft: true },

  "sprint.name": { en: "Speak Sprint", vi: "Nói nước rút", draft: true },
  "sprint.body": { en: "90 seconds. Say as many as you can. A run of right answers multiplies your score.", vi: "90 giây. Nói đúng càng nhiều càng tốt. Nói đúng liên tiếp sẽ được nhân điểm.", draft: true },
  "treasure.name": { en: "Treasure Talk", vi: "Kho báu biết nói", draft: true },
  "treasure.body": { en: "Say it right and choose a chest. A missed one comes back until you get it.", vi: "Nói đúng rồi chọn một rương. Câu nói sai sẽ quay lại đến khi con nói đúng.", draft: true },
  "best": { en: "Best: {n}", vi: "Cao nhất: {n}", draft: true },
  "play": { en: "Play", vi: "Chơi", draft: true },
  "unit.pick": { en: "What to play with", vi: "Chơi với bài nào", draft: true },
  "unit.now": { en: "This week in class", vi: "Tuần này trên lớp", draft: true },
  "unit.progress": { en: "{said} of {all} said, {kept} learned", vi: "Đã nói {said} trên {all}, đã thuộc {kept}", draft: true },
  "noBook": { en: "Games for this class are coming soon", vi: "Trò chơi cho lớp này sắp có", draft: true },
  "noBook.body": { en: "The first games use the lesson slides. This class's picture-and-say games are next.", vi: "Các trò chơi đầu tiên dùng bài giảng trên lớp. Trò chơi nhìn hình và nói cho lớp này sẽ có sau.", draft: true },
  "loading": { en: "Getting your games ready", vi: "Đang chuẩn bị trò chơi", draft: true },

  "mic.ask": { en: "Tap to turn on your microphone", vi: "Chạm để bật micro", draft: true },
  "mic.ask.body": { en: "The game listens only while a task is on screen. Nothing is recorded or kept.", vi: "Trò chơi chỉ nghe khi có câu hỏi trên màn hình. Không ghi âm, không lưu lại.", draft: true },
  "mic.denied": { en: "The microphone is switched off for this page", vi: "Micro đang bị tắt cho trang này", draft: true },
  "mic.denied.body": { en: "Ask a grown-up: open the browser's settings for this site, allow the microphone, then come back.", vi: "Nhờ người lớn: mở cài đặt của trình duyệt cho trang này, cho phép dùng micro, rồi quay lại.", draft: true },
  "mic.none": { en: "This device has no microphone we can use", vi: "Thiết bị này không có micro dùng được", draft: true },
  "mic.none.body": { en: "Try a phone or a laptop with a microphone.", vi: "Con thử bằng điện thoại hoặc máy tính có micro nhé.", draft: true },
  "mic.inapp": { en: "Open this page in Safari or Chrome", vi: "Hãy mở trang này bằng Safari hoặc Chrome", draft: true },
  "mic.inapp.body": { en: "Zalo and Facebook open links in their own window, which cannot use the microphone. Tap the menu (three dots), then \"Open in browser\".", vi: "Zalo và Facebook mở liên kết trong cửa sổ riêng, không dùng được micro. Chạm vào menu (ba chấm), rồi chọn \"Mở bằng trình duyệt\".", draft: true },
  "mic.engine": { en: "This browser cannot listen", vi: "Trình duyệt này không nghe được", draft: true },
  "mic.engine.body": { en: "Open the page in Chrome or Safari and try again.", vi: "Hãy mở trang bằng Chrome hoặc Safari rồi thử lại.", draft: true },
  "typed.label": { en: "Preview only: type what you would say, then press Enter", vi: "Chỉ để xem thử: gõ câu con sẽ nói rồi nhấn Enter", draft: true },

  "do.name": { en: "Say the word", vi: "Nói từ này", draft: true },
  "do.echo": { en: "Say it out loud", vi: "Đọc to câu này", draft: true },
  "do.recall.look": { en: "Remember it", vi: "Nhớ câu này", draft: true },
  "do.recall": { en: "Now say it from memory", vi: "Giờ nói lại theo trí nhớ", draft: true },
  "do.fix": { en: "Something is wrong. Say it right.", vi: "Câu này có lỗi. Con nói lại cho đúng.", draft: true },
  "do.join": { en: "Say it as one sentence", vi: "Nói thành một câu", draft: true },
  "do.use": { en: "Say your own sentence with this word", vi: "Tự đặt một câu có từ này và nói to", draft: true },
  "do.answer": { en: "Answer in a whole sentence", vi: "Trả lời bằng một câu đầy đủ", draft: true },
  "do.talk": { en: "Keep talking until the time is up", vi: "Nói liên tục đến khi hết giờ", draft: true },
  "listening": { en: "Listening", vi: "Đang nghe", draft: true },
  "hint.words": { en: "at least {n} words", vi: "ít nhất {n} từ", draft: true },
  "words.count": { en: "{n} words", vi: "{n} từ", draft: true },
  "skip": { en: "I don't know", vi: "Con chưa biết", draft: true },
  "done": { en: "I have finished", vi: "Con nói xong rồi", draft: true },
  "hear.it": { en: "Listen", vi: "Nghe", draft: true },
  "quit": { en: "Stop the game", vi: "Dừng trò chơi", draft: true },

  "why.ok.3": { en: "Clear and complete!", vi: "Rõ ràng và đầy đủ!", draft: true },
  "why.ok.2": { en: "You said it!", vi: "Con nói đúng rồi!", draft: true },
  "why.ok.1": { en: "Got it. Say it again later to make it stick.", vi: "Được rồi. Lần sau nói lại cho thật thuộc nhé.", draft: true },
  "why.silent": { en: "I could not hear you. Say it a bit louder.", vi: "Chưa nghe thấy con. Con nói to hơn một chút nhé.", draft: true },
  "why.not-it": { en: "Not this time. Here it is:", vi: "Lần này chưa đúng. Câu đúng là:", draft: true },
  "why.nearly": { en: "Nearly! The words in grey were missing:", vi: "Gần đúng rồi! Còn thiếu những từ màu xám:", draft: true },
  "why.missing-word": { en: "Use the word in your sentence.", vi: "Con dùng từ đó trong câu nhé.", draft: true },
  "why.too-short": { en: "Say a longer sentence.", vi: "Con nói câu dài hơn nhé.", draft: true },
  "why.read-back": { en: "That is the question. Now answer it.", vi: "Đó là câu hỏi. Giờ con trả lời nhé.", draft: true },
  "heard": { en: "I heard:", vi: "Đã nghe:", draft: true },
  "comes.back": { en: "It will come back soon.", vi: "Câu này sẽ sớm quay lại.", draft: true },

  "run": { en: "{n} in a row", vi: "{n} câu liên tiếp", draft: true },
  "chest.pick": { en: "Choose a chest", vi: "Chọn một rương", draft: true },
  "chest.won": { en: "{n} coins!", vi: "{n} xu!", draft: true },
  "power.hear": { en: "Hear it ({n} coins)", vi: "Nghe câu đúng ({n} xu)", draft: true },
  "power.again": { en: "Try again ({n} coins)", vi: "Thử lại ({n} xu)", draft: true },
  "next": { en: "Next", vi: "Tiếp", draft: true },
  "power.none": { en: "Not enough coins for another go.", vi: "Chưa đủ xu để thử lại.", draft: true },
  "coins.saved": { en: "{n} saved", vi: "Đã có {n} xu", draft: true },
  "tasks.left": { en: "{n} to go", vi: "Còn {n} câu", draft: true },

  "end.title": { en: "Well spoken!", vi: "Nói hay lắm!", draft: true },
  "end.title.low": { en: "Good try. Play again and beat it.", vi: "Cố gắng lắm. Chơi lại để vượt điểm này nhé.", draft: true },
  "end.score": { en: "Score", vi: "Điểm", draft: true },
  "end.said": { en: "{right} of {tasks} said right", vi: "Nói đúng {right} trên {tasks}", draft: true },
  "end.best": { en: "New best!", vi: "Kỷ lục mới!", draft: true },
  "end.points": { en: "+{n} class points", vi: "+{n} điểm lớp", draft: true },
  "end.points.cap": { en: "Today's class points from games are full. Playing still teaches you.", vi: "Điểm lớp từ trò chơi hôm nay đã đủ. Chơi tiếp vẫn giúp con giỏi hơn.", draft: true },
  "end.coins": { en: "+{n} coins", vi: "+{n} xu", draft: true },
  "end.streak": { en: "{n} days in a row", vi: "{n} ngày liên tiếp", draft: true },
  "end.streak.one": { en: "Your streak starts today", vi: "Chuỗi ngày của con bắt đầu từ hôm nay", draft: true },
  "end.missed": { en: "These come back next time:", vi: "Những câu này sẽ quay lại lần sau:", draft: true },
  "end.level.up": { en: "Your tasks are getting harder. That means you are getting better.", vi: "Câu hỏi của con đang khó dần. Nghĩa là con đang tiến bộ.", draft: true },
  "end.again": { en: "Play again", vi: "Chơi lại", draft: true },
  "end.home": { en: "Back to games", vi: "Về trang trò chơi", draft: true },
  "end.save.fail": { en: "The result could not be saved. Check the internet, then try again.", vi: "Chưa lưu được kết quả. Kiểm tra mạng rồi thử lại.", draft: true },
  "end.save.retry": { en: "Save again", vi: "Lưu lại", draft: true },

  // ---- Team Showdown (the class's big screen; English first, the teacher reads it out)
  "showdown.name": { en: "Team Showdown", vi: "Đấu đội", draft: true },
  "showdown.body": { en: "Two teams, one board. Every child takes a turn to speak. Say it right to win the square.", vi: "Hai đội, một bảng. Bạn nào cũng đến lượt nói. Nói đúng để thắng ô.", draft: true },
  "team.0": { en: "Gold team", vi: "Đội Vàng", draft: true },
  "team.1": { en: "Green team", vi: "Đội Xanh", draft: true },
  "showdown.shuffle": { en: "Mix the teams again", vi: "Chia đội lại", draft: true },
  "showdown.start": { en: "Start the game", vi: "Bắt đầu", draft: true },
  "showdown.few": { en: "A game needs at least two children in the room.", vi: "Cần ít nhất hai bạn trong lớp để chơi.", draft: true },
  "showdown.pick": { en: "{name}, choose a square", vi: "{name}, chọn một ô", draft: true },
  "showdown.speaks": { en: "{name} speaks", vi: "{name} nói", draft: true },
  "showdown.steal.go": { en: "{team} can steal it. {name} speaks.", vi: "{team} có thể giành ô này. {name} nói.", draft: true },
  "showdown.right": { en: "Right", vi: "Đúng", draft: true },
  "showdown.notyet": { en: "Not yet", vi: "Chưa đúng", draft: true },
  "showdown.mic.says": { en: "The microphone heard it as:", vi: "Micro nghe được:", draft: true },
  "showdown.judge": { en: "You decide. Keys: Y for right, N for not yet.", vi: "Thầy cô quyết định. Phím: Y là đúng, N là chưa đúng.", draft: true },
  "showdown.won": { en: "+{n} for {team}", vi: "+{n} cho {team}", draft: true },
  "showdown.double": { en: "Double square! +{n} for {team}", vi: "Ô nhân đôi! +{n} cho {team}", draft: true },
  "showdown.lucky": { en: "Lucky square! +{n} for {team}", vi: "Ô may mắn! +{n} cho {team}", draft: true },
  "showdown.stolen": { en: "Steal square! +{n} for {team}, {stolen} of them taken from the other team", vi: "Ô giành điểm! +{n} cho {team}, trong đó {stolen} điểm lấy từ đội kia", draft: true },
  "showdown.closed": { en: "No points this time. It was:", vi: "Lần này chưa có điểm. Câu đúng là:", draft: true },
  "showdown.wins": { en: "{team} wins!", vi: "{team} thắng!", draft: true },
  "showdown.draw": { en: "A draw. Well played, both teams!", vi: "Hòa. Cả hai đội chơi rất hay!", draft: true },
  "showdown.said": { en: "{n} things said right by the class", vi: "Cả lớp nói đúng {n} câu", draft: true },
  "showdown.saved": { en: "Saved. Class points went to {n} children for what they said.", vi: "Đã lưu. {n} bạn được cộng điểm lớp cho những câu đã nói.", draft: true },
  "showdown.nomic": { en: "Play without the microphone (you judge every answer)", vi: "Chơi không cần micro (thầy cô chấm từng câu)", draft: true },
  "showdown.end": { en: "End the game", vi: "Kết thúc", draft: true },
} satisfies Record<string, CopyEntry>;

export type SpeakCopyKey = keyof typeof speakCopy;

export function sw(key: SpeakCopyKey, vars: Record<string, string | number> = {}): { en: string; vi: string } {
  const e = speakCopy[key];
  const f = (s: string) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return { en: f(e.en), vi: f(e.vi) };
}
