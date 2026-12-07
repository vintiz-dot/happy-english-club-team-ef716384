/**
 * Words for "My journey" (owner, 7 Dec 2026, step 4): the child's own login and the family read the same page, in
 * English with the Vietnamese beneath. Where the two are addressed differently there is a `.child` and a `.family`
 * key. {name} is the child's given name.
 *
 * Every Vietnamese line is `draft: true`: written by the developer, not yet read by a Vietnamese speaker. The page says
 * so in one quiet line. English went through the humanizer skill: plain, short, no praise the figures do not earn, and
 * nothing that compares a child with a classmate.
 */
import type { CopyEntry } from "@/lib/copy/student";

export const journeyCopy = {
  "title.child": { en: "My journey", vi: "Hành trình của em", draft: true },
  "title.family": { en: "{name}'s journey", vi: "Hành trình của {name}", draft: true },
  "lead.child": { en: "What you have said and done in English, lesson by lesson. Only what a teacher checked is here.", vi: "Những gì em đã nói và làm bằng tiếng Anh qua từng buổi học. Ở đây chỉ có những gì giáo viên đã kiểm tra.", draft: true },
  "lead.family": { en: "What {name} has said and done in English, lesson by lesson. Only what a teacher checked is here.", vi: "Những gì {name} đã nói và làm bằng tiếng Anh qua từng buổi học. Ở đây chỉ có những gì giáo viên đã kiểm tra.", draft: true },
  "viDraft": { en: "The Vietnamese on this page is a draft.", vi: "Phần tiếng Việt trên trang này là bản nháp.", draft: true },

  "stat.speaking": { en: "Speaking time", vi: "Thời gian nói", draft: true },
  "stat.sentences": { en: "English sentences", vi: "Câu tiếng Anh", draft: true },
  "stat.words": { en: "New words", vi: "Từ mới", draft: true },
  "stat.lessons": { en: "Recorded lessons", vi: "Buổi học được ghi âm", draft: true },
  "stat.atLeast": { en: "At least this much: teachers have not named every voice yet.", vi: "Ít nhất là chừng này: giáo viên chưa xác định hết các giọng nói.", draft: true },
  "cmp.more": { en: "{n} more than the period before", vi: "Nhiều hơn {n} so với khoảng trước", draft: true },
  "cmp.same": { en: "The same as the period before", vi: "Bằng khoảng trước", draft: true },
  "cmp.fewer": { en: "{n} fewer than the period before", vi: "Ít hơn {n} so với khoảng trước", draft: true },

  "milestones.title": { en: "Milestones", vi: "Cột mốc", draft: true },
  "milestones.none": { en: "No milestones yet. The next ones are below.", vi: "Chưa có cột mốc nào. Các cột mốc tiếp theo ở bên dưới.", draft: true },
  "milestones.next": { en: "Next up", vi: "Sắp tới", draft: true },
  "milestones.progress": { en: "{have} of {need}", vi: "{have} trên {need}", draft: true },
  "milestones.reachedOn": { en: "Reached {date}", vi: "Đạt ngày {date}", draft: true },

  "words.title.child": { en: "In your own words", vi: "Chính lời của em", draft: true },
  "words.title.family": { en: "In {name}'s own words", vi: "Chính lời của {name}", draft: true },
  "words.body": { en: "Moments a teacher picked from recorded lessons.", vi: "Những khoảnh khắc giáo viên chọn từ các buổi học được ghi âm.", draft: true },

  "speaking.title": { en: "Speaking, lesson by lesson", vi: "Nói tiếng Anh qua từng buổi học", draft: true },
  "speaking.none": { en: "No recorded lessons in this period", vi: "Không có buổi học được ghi âm trong khoảng này", draft: true },
  "speaking.noneBody": { en: "A lesson shows here after it is recorded and the teacher has checked who spoke.", vi: "Buổi học sẽ hiện ở đây sau khi được ghi âm và giáo viên đã kiểm tra ai nói.", draft: true },

  "checked.title": { en: "Checked by a teacher", vi: "Giáo viên đã kiểm tra", draft: true },
  "checked.none": { en: "Nothing checked in this period yet", vi: "Chưa có mục nào được kiểm tra trong khoảng này", draft: true },
  "checked.noneBody": { en: "Homework, videos, class work and the rest show here once a teacher checks them.", vi: "Bài tập, video, bài làm trên lớp và các mục khác sẽ hiện ở đây khi giáo viên kiểm tra.", draft: true },

  "loading": { en: "Loading the journey", vi: "Đang tải hành trình", draft: true },
  "failed": { en: "The journey could not be loaded", vi: "Không tải được hành trình", draft: true },
  "failedBody": { en: "Nothing was changed. Try again in a moment.", vi: "Không có gì bị thay đổi. Vui lòng thử lại sau.", draft: true },
  "notOn": { en: "The journey is not ready yet", vi: "Hành trình chưa sẵn sàng", draft: true },
  "notOnBody": { en: "The school is switching it on. Come back soon.", vi: "Nhà trường đang mở tính năng này. Vui lòng quay lại sau.", draft: true },
  "howCounted": { en: "How this is counted", vi: "Cách tính", draft: true },

  "home.card.child": { en: "My journey", vi: "Hành trình của em", draft: true },
  "home.card.family": { en: "{name}'s journey", vi: "Hành trình của {name}", draft: true },
  "home.card.body": { en: "Speaking, milestones and everything a teacher checked.", vi: "Thời gian nói, các cột mốc và mọi thứ giáo viên đã kiểm tra.", draft: true },
} satisfies Record<string, CopyEntry>;

export type JourneyCopyKey = keyof typeof journeyCopy;

/** The entry with {name}-style blanks filled, in both languages. */
export function jw(key: JourneyCopyKey, vars: Record<string, string | number> = {}): { en: string; vi: string } {
  const e = journeyCopy[key];
  const f = (s: string) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return { en: f(e.en), vi: f(e.vi) };
}
