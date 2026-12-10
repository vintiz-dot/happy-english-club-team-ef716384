/**
 * Words for Class highlights (the clip upload page, its clip cards and the toast shown on other pages).
 * Every entry is { en, vi }: English is the line, the Vietnamese goes beneath it (`lang="vi"`, caption size).
 * Statuses are full sentences: no codes, no "Err". `{name}` style placeholders are filled by `fill()`.
 *
 * `draft: true` marks Vietnamese written by the developer and not yet read by a Vietnamese speaker: the list is
 * the owner's to have checked (an owner decision across Aurelia); nothing marked draft is final.
 *
 * Imports nothing, so node can load it (scripts/pgtest/highlight-uploads.test.mjs checks that every key the
 * queue's words use exists here, and that every entry has both languages).
 */
export interface CopyEntry {
  en: string;
  vi: string;
  draft?: true;
}

type Vars = Record<string, string | number>;

export const classHighlightsCopy = {
  // ---- the page
  "page.title": { en: "Class highlights", vi: "Clip nổi bật của lớp", draft: true },
  "page.intro": {
    en: "Short clips of your class for the reception TV. A clip shows only after an admin approves it.",
    vi: "Clip ngắn của lớp cho TV ở sảnh. Clip chỉ hiện sau khi quản trị viên duyệt.",
    draft: true,
  },

  // ---- adding clips
  "add.title": { en: "Add clips", vi: "Thêm clip", draft: true },
  "add.help": {
    en: "Film as many as you like. Each clip uploads while you film the next one or open another page. 15 to 45 seconds is best, 90 at most. A phone held on its side looks best on the TV.",
    vi: "Quay bao nhiêu clip cũng được. Mỗi clip tự tải lên trong lúc bạn quay clip tiếp theo hoặc mở trang khác. 15 đến 45 giây là tốt nhất, tối đa 90 giây. Quay ngang màn hình sẽ đẹp nhất trên TV.",
    draft: true,
  },
  "add.appOpen": {
    en: "Uploads keep going while the app is open. If you leave the app or lock the phone they pause, and they carry on when you come back.",
    vi: "Việc tải lên tiếp tục khi ứng dụng đang mở. Nếu bạn thoát ứng dụng hoặc khóa điện thoại, việc tải sẽ tạm dừng và tiếp tục khi bạn quay lại.",
    draft: true,
  },
  "add.shrinkNote": {
    en: "Clips are made ready for the reception TV (1080p at most) before they upload. On an iPhone you can pick several videos from Photos at once.",
    vi: "Clip được chuẩn bị cho TV ở sảnh (tối đa 1080p) trước khi tải lên. Trên iPhone, bạn có thể chọn nhiều video từ Ảnh cùng lúc.",
    draft: true,
  },
  "add.class": { en: "Class", vi: "Lớp", draft: true },
  "add.classPlaceholder": { en: "Choose a class", vi: "Chọn lớp", draft: true },
  "add.lesson": { en: "Lesson (optional)", vi: "Buổi học (không bắt buộc)", draft: true },
  "add.noLesson": { en: "No lesson", vi: "Không chọn buổi học", draft: true },
  "add.classLine": { en: "Class and lesson: {name}", vi: "Lớp và buổi học: {name}", draft: true },
  "add.classesLoading": { en: "Loading your classes…", vi: "Đang tải danh sách lớp…", draft: true },
  "add.classesFailed": { en: "Your classes could not be loaded.", vi: "Không tải được danh sách lớp.", draft: true },
  "add.noClasses": {
    en: "No classes are linked to your login. Ask an admin to check that you are the teacher or assistant of a class.",
    vi: "Tài khoản của bạn chưa gắn với lớp nào. Hãy nhờ quản trị viên kiểm tra bạn có phải giáo viên hoặc trợ giảng của lớp.",
    draft: true,
  },
  "add.record": { en: "Record in the app", vi: "Quay trong ứng dụng", draft: true },
  "add.choose": { en: "Choose videos", vi: "Chọn video", draft: true },
  "add.closeCamera": { en: "Close the camera", vi: "Đóng camera", draft: true },
  "add.adding": { en: "Adding…", vi: "Đang thêm…", draft: true },
  "add.needClass": { en: "Choose a class first.", vi: "Hãy chọn lớp trước.", draft: true },
  "add.signedOut": { en: "Please sign in again.", vi: "Hãy đăng nhập lại.", draft: true },
  "add.badType": {
    en: "{name} is not an MP4, MOV or WebM video, so it was not added.",
    vi: "{name} không phải video MP4, MOV hoặc WebM nên chưa được thêm.",
    draft: true,
  },
  "add.tooBig": {
    en: "{name} is too big to open here. Trim it to 15 to 45 seconds on your phone, or record it in the app.",
    vi: "{name} quá lớn để mở ở đây. Hãy cắt còn 15 đến 45 giây trên điện thoại, hoặc quay trong ứng dụng.",
    draft: true,
  },
  "add.tooLong": {
    en: "{name} is {n} seconds long. Keep it under {max} seconds; 15 to 45 is best.",
    vi: "{name} dài {n} giây. Hãy giữ dưới {max} giây; 15 đến 45 giây là tốt nhất.",
    draft: true,
  },
  "add.failed": { en: "{name} could not be added. Try again.", vi: "Chưa thêm được {name}. Hãy thử lại.", draft: true },
  "add.dismiss": { en: "Dismiss", vi: "Đóng", draft: true },

  // ---- the list of new clips
  "clips.title": { en: "Your new clips ({n})", vi: "Clip mới của bạn ({n})", draft: true },
  "clips.help": {
    en: "Add the details while a clip uploads, tick the box, then send it. Clips stay on this device until they are sent.",
    vi: "Thêm thông tin trong lúc clip tải lên, đánh dấu đồng ý rồi gửi. Clip được giữ trên thiết bị này đến khi gửi xong.",
    draft: true,
  },
  "clips.sendAll": { en: "Send {n} for approval", vi: "Gửi {n} clip để duyệt", draft: true },
  "clips.sendAllWhy": {
    en: "Only clips that have uploaded and have the consent box ticked are sent.",
    vi: "Chỉ những clip đã tải lên và đã đánh dấu đồng ý mới được gửi.",
    draft: true,
  },

  // ---- one clip's card
  "card.remove": { en: "Remove this clip", vi: "Xóa clip này", draft: true },
  "card.removeConfirm": {
    en: "Remove this clip? If it has uploaded, its file is deleted too.",
    vi: "Xóa clip này? Nếu clip đã tải lên, tệp cũng sẽ bị xóa.",
    draft: true,
  },
  "card.title": { en: "Title (optional)", vi: "Tiêu đề (không bắt buộc)", draft: true },
  "card.more": { en: "Captions and children", vi: "Chú thích và các bé", draft: true },
  "card.moreChildren": { en: "Children: {names}", vi: "Các bé: {names}", draft: true },
  "card.moreNoChildren": { en: "No children named", vi: "Chưa chọn bé nào", draft: true },
  "card.captionVi": { en: "Caption in Vietnamese (optional)", vi: "Chú thích tiếng Việt (không bắt buộc)", draft: true },
  "card.captionEn": { en: "Caption in English (optional)", vi: "Chú thích tiếng Anh (không bắt buộc)", draft: true },
  "card.kids": { en: "Children in the clip", vi: "Các bé trong clip", draft: true },
  "card.noKids": { en: "No children are enrolled in this class now.", vi: "Hiện chưa có bé nào ghi danh vào lớp này.", draft: true },
  "card.consent": {
    en: "Every child in this clip is happy to be filmed.",
    vi: "Mọi bé trong clip này đều đồng ý được quay.",
    draft: true,
  },
  "card.send": { en: "Send for approval", vi: "Gửi để duyệt", draft: true },
  "card.sendWaitUpload": {
    en: "You can send it once the upload has finished.",
    vi: "Bạn có thể gửi khi clip tải lên xong.",
    draft: true,
  },
  "card.sendTick": { en: "Tick the box above to send this clip.", vi: "Hãy đánh dấu ô ở trên để gửi clip này.", draft: true },
  "card.tryAgain": { en: "Try again", vi: "Thử lại", draft: true },

  // ---- the state badge
  "badge.waiting": { en: "Waiting", vi: "Đang chờ", draft: true },
  "badge.shrinking": { en: "Shrinking {n} %", vi: "Đang thu nhỏ {n} %", draft: true },
  "badge.uploading": { en: "Uploading", vi: "Đang tải lên", draft: true },
  "badge.uploaded": { en: "Uploaded", vi: "Đã tải lên", draft: true },
  "badge.sending": { en: "Sending", vi: "Đang gửi", draft: true },
  "badge.connection": { en: "Waiting for connection", vi: "Chờ kết nối", draft: true },
  "badge.failedUpload": { en: "Didn't upload", vi: "Chưa tải lên được", draft: true },
  "badge.failedSend": { en: "Didn't send", vi: "Chưa gửi được", draft: true },

  // ---- the sentence under the badge
  "line.waitTurn": { en: "This clip is waiting for its turn.", vi: "Clip này đang chờ đến lượt.", draft: true },
  "line.shrinking": { en: "Getting it ready for the reception TV.", vi: "Đang chuẩn bị cho TV ở sảnh.", draft: true },
  "line.uploading": {
    en: "Uploading. You can film the next clip or open another page; leaving the app pauses it.",
    vi: "Đang tải lên. Bạn có thể quay clip tiếp theo hoặc mở trang khác; thoát ứng dụng sẽ tạm dừng việc tải.",
    draft: true,
  },
  "line.uploaded": {
    en: "Uploaded. Send it for approval when you are ready.",
    vi: "Đã tải lên. Hãy gửi để duyệt khi bạn sẵn sàng.",
    draft: true,
  },
  "line.sending": { en: "Sending it for approval.", vi: "Đang gửi để duyệt.", draft: true },
  "line.connection": {
    en: "The connection dropped. It will try again by itself.",
    vi: "Mất kết nối. Clip sẽ tự thử lại.",
    draft: true,
  },
  "line.tick": { en: "Uploaded. Tick the box to send it.", vi: "Đã tải lên. Hãy đánh dấu ô để gửi.", draft: true },

  // ---- why a clip stopped (the failure panel)
  "fail.lost": {
    en: "This video was lost when the page reloaded. Remove the clip and add it again.",
    vi: "Video này bị mất khi tải lại trang. Hãy xóa clip và thêm lại.",
    draft: true,
  },
  "fail.tooBig": {
    en: "This clip is still over 100 MB after it was shrunk. Trim it to 15 to 45 seconds and add it again.",
    vi: "Clip này vẫn trên 100 MB sau khi thu nhỏ. Hãy cắt còn 15 đến 45 giây rồi thêm lại.",
    draft: true,
  },
  "fail.connection": {
    en: "The upload kept failing because the connection is poor. Try again when you have a better signal.",
    vi: "Việc tải lên liên tục thất bại do kết nối kém. Hãy thử lại khi sóng tốt hơn.",
    draft: true,
  },
  "fail.refused": {
    en: "The school's server did not accept this upload. You may no longer be a teacher of this class.",
    vi: "Máy chủ của trường không nhận clip này. Có thể bạn không còn là giáo viên của lớp này.",
    draft: true,
  },
  "fail.notEnrolled": {
    en: "A child named in this clip is no longer enrolled in the class. Untick that child, then try again.",
    vi: "Một bé được chọn trong clip không còn ghi danh vào lớp. Hãy bỏ chọn bé đó rồi thử lại.",
    draft: true,
  },
  "fail.sendRefused": {
    en: "The school's server did not accept this clip for approval. Check the details and try again.",
    vi: "Máy chủ của trường không nhận clip để duyệt. Hãy kiểm tra thông tin rồi thử lại.",
    draft: true,
  },
  "fail.sendConnection": {
    en: "The clip is uploaded, but it could not be sent for approval because the connection failed. Try again.",
    vi: "Clip đã tải lên nhưng chưa gửi để duyệt được vì mất kết nối. Hãy thử lại.",
    draft: true,
  },
  "fail.unknown": { en: "Something went wrong with this clip. Try again.", vi: "Có sự cố với clip này. Hãy thử lại.", draft: true },

  // ---- what the shrink did (a note on the card)
  "note.shrunk": {
    en: "Made ready for the TV: {w}x{h}, {from} MB to {to} MB.",
    vi: "Đã chuẩn bị cho TV: {w}x{h}, từ {from} MB còn {to} MB.",
    draft: true,
  },
  "note.unsupported": {
    en: "This browser could not shrink the clip, so it uploads as it is.",
    vi: "Trình duyệt này không thu nhỏ được clip nên sẽ tải lên nguyên bản.",
    draft: true,
  },
  "note.shrinkBroken": {
    en: "The shrunk copy froze at {at} s, so the original uploads instead.",
    vi: "Bản thu nhỏ bị đứng hình ở giây {at} nên sẽ tải lên bản gốc.",
    draft: true,
  },
  "note.shrinkFailed": {
    en: "The clip could not be shrunk, so it uploads as it is.",
    vi: "Không thu nhỏ được clip nên sẽ tải lên nguyên bản.",
    draft: true,
  },

  // ---- the toast on other pages
  "toast.open": { en: "Open", vi: "Mở", draft: true },
  "toast.working.one": {
    en: "Uploading 1 clip. It carries on while the app is open; leaving the app pauses it, and it resumes when you come back.",
    vi: "Đang tải lên 1 clip. Việc tải tiếp tục khi ứng dụng đang mở; thoát ứng dụng sẽ tạm dừng và tiếp tục khi bạn quay lại.",
    draft: true,
  },
  "toast.working.many": {
    en: "Uploading {n} clips. They carry on while the app is open; leaving the app pauses them, and they resume when you come back.",
    vi: "Đang tải lên {n} clip. Việc tải tiếp tục khi ứng dụng đang mở; thoát ứng dụng sẽ tạm dừng và tiếp tục khi bạn quay lại.",
    draft: true,
  },
  "toast.ready.one": { en: "1 clip uploaded. Send it for approval.", vi: "Đã tải lên 1 clip. Hãy gửi để duyệt.", draft: true },
  "toast.ready.many": { en: "{n} clips uploaded. Send them for approval.", vi: "Đã tải lên {n} clip. Hãy gửi để duyệt.", draft: true },
  "toast.problem.one": { en: "1 clip did not upload or send. Open it to try again.", vi: "1 clip chưa tải lên hoặc chưa gửi được. Mở để thử lại.", draft: true },
  "toast.problem.many": { en: "{n} clips did not upload or send. Open them to try again.", vi: "{n} clip chưa tải lên hoặc chưa gửi được. Mở để thử lại.", draft: true },
  "toast.sent.one": { en: "Sent for approval.", vi: "Đã gửi để duyệt.", draft: true },
  "toast.sent.many": { en: "{n} clips sent for approval.", vi: "Đã gửi {n} clip để duyệt.", draft: true },

  // ---- my clips (already sent)
  "mine.title": { en: "My clips", vi: "Clip của tôi", draft: true },
  "mine.none": { en: "Nothing sent yet.", vi: "Chưa gửi clip nào.", draft: true },
  "mine.untitled": { en: "Untitled clip", vi: "Clip chưa đặt tên", draft: true },
  "mine.pending": { en: "Waiting for approval", vi: "Đang chờ duyệt", draft: true },
  "mine.approved": { en: "Approved", vi: "Đã duyệt", draft: true },
  "mine.rejected": { en: "Not approved", vi: "Chưa được duyệt", draft: true },
  "mine.delete": { en: "Delete this clip", vi: "Xóa clip này", draft: true },
  "mine.deleteConfirm": { en: "Delete this clip?", vi: "Xóa clip này?", draft: true },
  "mine.deleteFailed": { en: "This clip could not be deleted. Try again.", vi: "Chưa xóa được clip này. Hãy thử lại.", draft: true },
} as const;

export type ClassHighlightsKey = keyof typeof classHighlightsCopy;

export function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, k) => (k in vars ? String(vars[k]) : whole));
}

/** The English line for a key (a key not in the dictionary is returned as written, so a slip shows up on screen). */
export function hlEn(key: string, vars?: Vars): string {
  const e = (classHighlightsCopy as Record<string, CopyEntry>)[key];
  return e ? fill(e.en, vars) : key;
}
export function hlVi(key: string, vars?: Vars): string {
  const e = (classHighlightsCopy as Record<string, CopyEntry>)[key];
  return e ? fill(e.vi, vars) : key;
}
