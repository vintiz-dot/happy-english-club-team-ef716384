/**
 * Words for the front door: sign-in, sign-up, password reset, the access-card claim and the
 * not-found screen (Project Aurelia package AUTH). Same shape as student.ts:
 * every entry is { en, vi }. These are the screens parents meet first, so every label, helper, error
 * and button carries the Vietnamese beneath the English.
 *
 * `draft: true` marks Vietnamese drafted by the developer and not yet read by a Vietnamese speaker.
 * Voice: plain, calm, short, no exclamation marks, no game talk (XP, quests, ranks) at the door, and
 * every failure says what to do next.
 */
import type { CopyEntry } from "@/lib/copy/student";

export const authCopy = {
  // ---------------------------------------------------------------- brand panel
  "brand.line": { en: "Your school day starts here.", vi: "Một ngày học của bạn bắt đầu từ đây.", draft: true },
  "brand.body": {
    en: "Lessons, progress and school news for students, families and staff.",
    vi: "Bài học, sự tiến bộ và tin tức của trường dành cho học sinh, gia đình và giáo viên.",
    draft: true,
  },

  // ---------------------------------------------------------------- sign-in page
  "tabs.label": { en: "Sign in or create an account", vi: "Đăng nhập hoặc tạo tài khoản", draft: true },
  "tab.login": { en: "Sign in", vi: "Đăng nhập", draft: true },
  "tab.signup": { en: "Create account", vi: "Tạo tài khoản", draft: true },

  // One heading per state; sign-in and sign-up have no sub-line (round 2: the tab and the button say it).
  "login.title": { en: "Welcome back", vi: "Chào mừng bạn quay lại", draft: true },
  "signup.title": { en: "Join Happy English Club", vi: "Tham gia Happy English Club", draft: true },
  "forgot.title": { en: "Reset your password", vi: "Đặt lại mật khẩu", draft: true },
  "forgot.sub": {
    en: "We will email you a link to choose a new password.",
    vi: "Chúng tôi sẽ gửi email kèm đường dẫn để bạn chọn mật khẩu mới.",
    draft: true,
  },

  "field.email": { en: "Email", vi: "Địa chỉ email", draft: true },
  "field.password": { en: "Password", vi: "Mật khẩu", draft: true },
  "field.passwordRule6": { en: "At least 6 characters.", vi: "Ít nhất 6 ký tự.", draft: true },
  "field.showPassword": { en: "Show password", vi: "Hiện mật khẩu", draft: true },

  "role.legend": { en: "I am", vi: "Tôi là", draft: true },
  "role.student": { en: "A student", vi: "Học sinh", draft: true },
  "role.family": { en: "A family", vi: "Phụ huynh / gia đình", draft: true },
  "role.studentHelp": {
    en: "Choose this if you are learning at HEC.",
    vi: "Chọn mục này nếu bạn đang học tại HEC.",
    draft: true,
  },
  "role.familyHelp": {
    en: "The school will link your account to your child.",
    vi: "Nhà trường sẽ liên kết tài khoản của bạn với con.",
    draft: true,
  },
  "role.staffHelp": {
    en: "Teachers and staff: the school creates your login.",
    vi: "Giáo viên và nhân viên: nhà trường sẽ tạo tài khoản cho bạn.",
    draft: true,
  },

  "forgot.link": { en: "Forgot password?", vi: "Quên mật khẩu?", draft: true },
  "back.toSignIn": { en: "Back to sign in", vi: "Quay lại đăng nhập", draft: true },

  "submit.login": { en: "Sign in", vi: "Đăng nhập", draft: true },
  "submit.loginBusy": { en: "Signing in...", vi: "Đang đăng nhập...", draft: true },
  "submit.signup": { en: "Create account", vi: "Tạo tài khoản", draft: true },
  "submit.signupBusy": { en: "Creating account...", vi: "Đang tạo tài khoản...", draft: true },
  "submit.forgot": { en: "Send reset link", vi: "Gửi đường dẫn đặt lại", draft: true },
  "submit.forgotBusy": { en: "Sending...", vi: "Đang gửi...", draft: true },

  "notice.resetSent": {
    en: "Reset email sent. Check your inbox, and the spam folder if it is not there.",
    vi: "Đã gửi email đặt lại. Hãy kiểm tra hộp thư, và cả thư mục spam nếu không thấy.",
    draft: true,
  },

  "card.title": { en: "Have a school access card?", vi: "Bạn có thẻ truy cập của trường?", draft: true },
  "card.bodyLogin": {
    en: "Use the code on your card to set a new password.",
    vi: "Dùng mã trên thẻ để đặt mật khẩu mới.",
    draft: true,
  },
  "card.bodyForgot": {
    en: "Forgot your email too? Use the code on your access card instead.",
    vi: "Quên cả email? Hãy dùng mã trên thẻ truy cập.",
    draft: true,
  },
  "card.action": { en: "Use my access code", vi: "Dùng mã truy cập", draft: true },

  "demo.summary": { en: "Explore the student demo", vi: "Xem bản thử dành cho học sinh", draft: true },
  "demo.body": {
    en: "Ask us for the demo password. The demo is a sample student account with fictional data.",
    vi: "Hãy hỏi chúng tôi mật khẩu bản thử. Bản thử là một tài khoản học sinh mẫu với dữ liệu không có thật.",
    draft: true,
  },
  "demo.password": { en: "Demo password", vi: "Mật khẩu bản thử", draft: true },
  "demo.enter": { en: "Enter student demo", vi: "Vào bản thử", draft: true },

  "bootstrap.title": { en: "System setup required", vi: "Cần thiết lập hệ thống", draft: true },
  "bootstrap.body": {
    en: "No admin account exists yet. Create the first one to get started.",
    vi: "Chưa có tài khoản quản trị nào. Hãy tạo tài khoản đầu tiên để bắt đầu.",
    draft: true,
  },
  "bootstrap.action": { en: "Create first admin", vi: "Tạo quản trị viên đầu tiên", draft: true },
  "bootstrap.busy": { en: "Setting up...", vi: "Đang thiết lập...", draft: true },

  // ---------------------------------------------------------------- sign-in errors (said in place, never only a toast)
  "error.schoolHandle": {
    en: "This is a school login. There is no mailbox for this address, so we cannot email you a reset. Ask the school for a new access card.",
    vi: "Đây là tài khoản do trường cấp. Địa chỉ này không có hộp thư nên chúng tôi không thể gửi email đặt lại. Hãy xin nhà trường một thẻ truy cập mới.",
    draft: true,
  },
  "error.invalidCredentials": {
    en: "That email and password do not match an account. Check both and try again, or reset your password.",
    vi: "Email và mật khẩu không khớp với tài khoản nào. Hãy kiểm tra lại cả hai rồi thử lại, hoặc đặt lại mật khẩu.",
    draft: true,
  },
  "error.notConfirmed": {
    en: "This email address has not been confirmed yet. Open the link in the email we sent you, then sign in.",
    vi: "Địa chỉ email này chưa được xác nhận. Hãy mở đường dẫn trong email chúng tôi đã gửi, rồi đăng nhập.",
    draft: true,
  },
  "error.alreadyRegistered": {
    en: "An account with this email already exists. Sign in instead, or reset the password.",
    vi: "Đã có tài khoản dùng email này. Hãy đăng nhập, hoặc đặt lại mật khẩu.",
    draft: true,
  },
  "error.rateLimited": {
    en: "Too many tries in a short time. Wait a few minutes, then try again.",
    vi: "Bạn đã thử quá nhiều lần trong thời gian ngắn. Hãy đợi vài phút rồi thử lại.",
    draft: true,
  },
  "error.network": {
    en: "We could not reach the school's server. Check your internet connection and try again.",
    vi: "Không kết nối được tới máy chủ của trường. Hãy kiểm tra kết nối mạng rồi thử lại.",
    draft: true,
  },
  "error.genericNext": {
    en: "Try again. If it keeps happening, contact the school.",
    vi: "Hãy thử lại. Nếu lỗi vẫn còn, hãy liên hệ nhà trường.",
    draft: true,
  },
  // An answer this page cannot classify: this line, then the service's own sentence beneath in a quieter style.
  "error.unknown": {
    en: "The sign-in service answered with a message this page does not recognise.",
    vi: "Dịch vụ đăng nhập trả lời bằng một thông báo mà trang này không nhận ra.",
    draft: true,
  },
  "error.detailLabel": { en: "The system's own message:", vi: "Thông báo gốc của hệ thống:", draft: true },
  "error.passwordShort": {
    en: "This password is too short. Use at least 6 characters.",
    vi: "Mật khẩu này quá ngắn. Hãy dùng ít nhất 6 ký tự.",
    draft: true,
  },
  "error.weakPassword": {
    en: "This password was refused as too easy to guess. Choose a longer one, mixing letters and numbers.",
    vi: "Mật khẩu này bị từ chối vì quá dễ đoán. Hãy chọn mật khẩu dài hơn, có cả chữ và số.",
    draft: true,
  },
  "error.samePassword": {
    en: "The new password is the same as the old one. Choose a different password.",
    vi: "Mật khẩu mới giống mật khẩu cũ. Hãy chọn một mật khẩu khác.",
    draft: true,
  },
  "error.sessionMissing": {
    en: "This reset link has expired or was already used, so the password could not be changed.",
    vi: "Đường dẫn đặt lại này đã hết hạn hoặc đã được dùng, nên chưa đổi được mật khẩu.",
    draft: true,
  },

  // ---------------------------------------------------------------- toasts (the English is the toast's own text)
  "toast.welcomeBack": { en: "Welcome back!", vi: "Chào mừng bạn quay lại.", draft: true },
  "toast.accountCreated": { en: "Account created!", vi: "Đã tạo tài khoản.", draft: true },
  "toast.demoWelcome": { en: "Welcome to the demo!", vi: "Chào mừng bạn đến với bản thử.", draft: true },
  "toast.demoFailed": {
    en: "That demo password isn't right, or the demo is currently switched off. Please contact us for access.",
    vi: "Mật khẩu bản thử không đúng, hoặc bản thử đang tắt. Hãy liên hệ với chúng tôi để được vào.",
    draft: true,
  },
  "toast.passwordUpdated": { en: "Password updated successfully!", vi: "Đã cập nhật mật khẩu.", draft: true },
  // C1 (A4): success is said as what happened, distinct from every failure: the password is saved AND you are in.
  "toast.allSet": {
    en: "Your password is saved and you are signed in.",
    vi: "Mật khẩu của bạn đã được lưu và bạn đã đăng nhập.",
    draft: true,
  },
  // C1: the first-admin set-up, Vietnamese beneath its English toasts
  "toast.bootstrapDone": {
    en: "Admin account created",
    vi: "Đã tạo tài khoản quản trị. Hãy lưu lại thông tin đăng nhập ở trên và đổi mật khẩu ngay.",
    draft: true,
  },
  "toast.bootstrapFailed": {
    en: "Bootstrap failed",
    vi: "Chưa thiết lập được tài khoản quản trị đầu tiên. Hãy thử lại; nếu vẫn lỗi, hãy xem thông báo bằng tiếng Anh ở trên.",
    draft: true,
  },
  "toast.passwordChanged": { en: "Password changed", vi: "Đã đổi mật khẩu.", draft: true },

  // ---------------------------------------------------------------- arriving from the access-card page
  "arrive.saved": {
    en: "Your new password is saved. Sign in with it now.",
    vi: "Mật khẩu mới của bạn đã được lưu. Hãy đăng nhập bằng mật khẩu đó ngay bây giờ.",
    draft: true,
  },
  "arrive.login": { en: "Your login: {email}", vi: "Tên đăng nhập của bạn: {email}", draft: true },
  "arrive.loginFromCard": {
    en: "Use the address printed beside \"Your login\" on your card.",
    vi: "Hãy dùng địa chỉ in cạnh dòng \"Your login\" trên thẻ của bạn.",
    draft: true,
  },
  "arrive.unsure": {
    en: "We could not confirm that your new password was saved. Try signing in with it. If that does not work, go back to the card page and try the code again.",
    vi: "Chưa xác nhận được mật khẩu mới đã được lưu. Hãy thử đăng nhập bằng mật khẩu đó. Nếu không được, hãy quay lại trang thẻ và nhập lại mã.",
    draft: true,
  },

  // ---------------------------------------------------------------- in-app browsers (Zalo, Facebook)
  "inApp.note": {
    en: "Opened inside Zalo or Facebook? If sign-in or the camera misbehaves, open this page in Chrome or Safari: tap the menu (three dots) and choose Open in browser.",
    vi: "Đang mở trong Zalo hoặc Facebook? Nếu đăng nhập hoặc camera gặp lỗi, hãy mở trang này bằng Chrome hoặc Safari: bấm menu (ba chấm) rồi chọn Mở bằng trình duyệt.",
    draft: true,
  },

  // ---------------------------------------------------------------- reset password page
  "reset.checking": { en: "Checking your reset link...", vi: "Đang kiểm tra đường dẫn đặt lại...", draft: true },
  "reset.checkingHelp": {
    en: "This takes a few seconds.",
    vi: "Việc này mất vài giây.",
    draft: true,
  },
  // The link could not be used: the provider said so in the address, or no recovery session came.
  "reset.expiredTitle": {
    en: "This reset link has expired or was already used",
    vi: "Đường dẫn đặt lại này đã hết hạn hoặc đã được dùng",
    draft: true,
  },
  "reset.expiredBody": {
    en: "A reset link works once, and only for a short time. Ask for a new one: it arrives by email in a minute or two.",
    vi: "Mỗi đường dẫn đặt lại chỉ dùng được một lần và trong thời gian ngắn. Hãy yêu cầu đường dẫn mới: email sẽ đến sau một hai phút.",
    draft: true,
  },
  "reset.expiredCard": {
    en: "No email for this account, or it is a school login? Use the code on your access card instead.",
    vi: "Tài khoản không có email, hoặc là tài khoản do trường cấp? Hãy dùng mã trên thẻ truy cập.",
    draft: true,
  },
  // The way to the access card, as a link that looks like one (Aurelia C5, R8 Minor 10).
  "reset.expiredCardLink": { en: "Use my access card", vi: "Dùng thẻ truy cập của tôi", draft: true },
  // No answer at all within the wait: said as slowness, not as an expired link.
  "reset.slowTitle": { en: "This reset link is taking too long to open", vi: "Đường dẫn đặt lại mở quá lâu", draft: true },
  "reset.slowBody": {
    en: "Check your connection and reload this page. If it still does not open, the link may have expired: ask for a new one.",
    vi: "Hãy kiểm tra kết nối mạng rồi tải lại trang. Nếu vẫn không mở được, đường dẫn có thể đã hết hạn: hãy yêu cầu đường dẫn mới.",
    draft: true,
  },
  "reset.reload": { en: "Reload this page", vi: "Tải lại trang", draft: true },
  "reset.requestNew": { en: "Request a new link", vi: "Yêu cầu đường dẫn mới", draft: true },
  "reset.title": { en: "Choose a new password", vi: "Chọn mật khẩu mới", draft: true },
  "reset.sub": {
    en: "Pick a password you will remember and others will not guess.",
    vi: "Chọn mật khẩu bạn dễ nhớ nhưng người khác khó đoán.",
    draft: true,
  },
  "reset.new": { en: "New password", vi: "Mật khẩu mới", draft: true },
  "reset.confirm": { en: "Type the new password again", vi: "Nhập lại mật khẩu mới", draft: true },
  "reset.strength.short": { en: "Too short", vi: "Quá ngắn", draft: true },
  "reset.strength.fair": { en: "Fair", vi: "Tạm được", draft: true },
  "reset.strength.good": { en: "Good", vi: "Tốt", draft: true },
  "reset.strength.strong": { en: "Strong", vi: "Mạnh", draft: true },
  "reset.strengthLabel": { en: "Password strength", vi: "Độ mạnh của mật khẩu", draft: true },
  "reset.mismatch": { en: "The two passwords do not match yet.", vi: "Hai mật khẩu chưa khớp.", draft: true },
  "reset.match": { en: "The passwords match.", vi: "Hai mật khẩu đã khớp.", draft: true },
  "reset.submit": { en: "Update password", vi: "Cập nhật mật khẩu", draft: true },
  "reset.busy": { en: "Updating...", vi: "Đang cập nhật...", draft: true },
  "reset.doneTitle": { en: "Password updated", vi: "Đã cập nhật mật khẩu", draft: true },
  "reset.doneBody": {
    en: "Your password has been changed. Taking you to your home page...",
    vi: "Mật khẩu của bạn đã được đổi. Đang đưa bạn về trang chính...",
    draft: true,
  },
  "reset.failedNext": {
    en: "Try again. If the link has expired, request a new one from the sign-in page.",
    vi: "Hãy thử lại. Nếu đường dẫn đã hết hạn, hãy yêu cầu đường dẫn mới ở trang đăng nhập.",
    draft: true,
  },

  // ---------------------------------------------------------------- claim access (printed card)
  "claim.title": { en: "Set up your account", vi: "Thiết lập tài khoản", draft: true },
  // round 3 (R2-AUTH Minor 9): one short sentence; the numbered steps already say "code, then password"
  "claim.sub": {
    en: "Use the code on the card the school gave you.",
    vi: "Dùng mã trên thẻ nhà trường đã cấp.",
    draft: true,
  },
  // The step number is drawn beside each label (ClaimAccess `StepLabel`), so the labels carry no number.
  "claim.code": { en: "The code on your card", vi: "Mã trên thẻ của bạn", draft: true },
  "claim.codeHelp": {
    // round 3 (Minor 9): one line
    en: "Capitals are added for you.",
    vi: "Chữ in hoa được tự thêm.",
    draft: true,
  },
  "claim.password": { en: "Choose a password", vi: "Chọn mật khẩu", draft: true },
  "claim.passwordRule8": { en: "At least 6 characters.", vi: "Ít nhất 6 ký tự.", draft: true },
  "claim.confirm": { en: "Type the password again", vi: "Nhập lại mật khẩu", draft: true },
  "claim.mismatchLive": { en: "The two passwords do not match yet.", vi: "Hai mật khẩu chưa khớp.", draft: true },
  "claim.matchLive": { en: "The passwords match.", vi: "Hai mật khẩu đã khớp.", draft: true },
  "claim.submit": { en: "Set my password", vi: "Đặt mật khẩu", draft: true },
  "claim.busy": { en: "Setting up...", vi: "Đang thiết lập...", draft: true },
  // C1 (A4): the second step of a successful claim, said apart from the first, so success is never confused with
  // a failure or with a page that hangs: the code was accepted and the password saved; now the sign-in.
  "claim.signingIn": {
    en: "Password saved. Signing you in...",
    vi: "Đã lưu mật khẩu. Đang đăng nhập cho bạn...",
    draft: true,
  },
  "claim.private": {
    en: "Only you will know this password. The school cannot see it. The code works once.",
    vi: "Chỉ bạn biết mật khẩu này, nhà trường không xem được. Mã chỉ dùng được một lần.",
    draft: true,
  },
  "claim.lostCard": {
    en: "Lost the card, or the code no longer works? The school can print you a new one.",
    vi: "Mất thẻ, hoặc mã không còn dùng được? Nhà trường có thể in cho bạn thẻ mới.",
    draft: true,
  },
  "claim.already": { en: "Already set up?", vi: "Đã thiết lập rồi?", draft: true },
  "claim.signIn": { en: "Sign in", vi: "Đăng nhập", draft: true },
  // The two local checks. `en` is EXACTLY the sentence ClaimAccess sets, so the screen can find the Vietnamese.
  "claim.error.short": {
    en: "Please choose a password of at least 6 characters.",
    vi: "Hãy chọn mật khẩu có ít nhất 6 ký tự.",
    draft: true,
  },
  "claim.error.mismatch": { en: "The two passwords do not match.", vi: "Hai mật khẩu không khớp.", draft: true },
  "claim.error.code": {
    en: "That code is not valid. It may have been used already or expired — ask the school for a new one.",
    vi: "Mã này không hợp lệ. Có thể mã đã được dùng hoặc đã hết hạn — hãy xin nhà trường mã mới.",
    draft: true,
  },
  "claim.error.next": {
    en: "Check the code on the card and try again. If it still does not work, ask the school for a new card.",
    vi: "Hãy kiểm tra lại mã trên thẻ rồi thử lại. Nếu vẫn không được, hãy xin nhà trường thẻ mới.",
    draft: true,
  },
  // Said after a try whose answer never arrived: that try may have gone through and used the code.
  "claim.error.codeAfterLost": {
    en: "Your earlier try may have gone through before the connection dropped. If so, your new password is already saved: try signing in with it first.",
    vi: "Lần thử trước có thể đã thành công trước khi mất kết nối. Nếu vậy, mật khẩu mới đã được lưu: hãy thử đăng nhập bằng mật khẩu đó trước.",
    draft: true,
  },
  // 429 from the IP limit (10 tries per 10 minutes). {minutes} comes from the answer's own `retryAfter`.
  "claim.error.rateLimited": {
    en: "Too many tries from this connection. Wait {minutes} minutes, then try once more.",
    vi: "Đã thử quá nhiều lần từ kết nối này. Hãy đợi {minutes} phút rồi thử lại một lần.",
    draft: true,
  },
  "claim.error.rateLimitedOne": {
    en: "Too many tries from this connection. Wait 1 minute, then try once more.",
    vi: "Đã thử quá nhiều lần từ kết nối này. Hãy đợi 1 phút rồi thử lại một lần.",
    draft: true,
  },
  "claim.error.rateLimitedNoTime": {
    en: "Too many tries from this connection. Wait about 10 minutes, then try once more.",
    vi: "Đã thử quá nhiều lần từ kết nối này. Hãy đợi khoảng 10 phút rồi thử lại một lần.",
    draft: true,
  },
  "claim.error.rateLimitedNext": {
    en: "Waiting does not use up your code. Before the next try, check each character against the card.",
    vi: "Việc chờ không làm mất mã của bạn. Trước lần thử sau, hãy so từng ký tự với thẻ.",
    draft: true,
  },
  // The code was accepted, but the sign-in service would not take the password (redeem-access-code:176).
  "claim.error.passwordRefused": {
    en: "Your code was accepted, but this password was refused.",
    vi: "Mã của bạn hợp lệ, nhưng mật khẩu này bị từ chối.",
    draft: true,
  },
  "claim.error.passwordRefusedNext": {
    en: "Choose a different password: longer, with letters and numbers mixed. Each try counts against the card, so if several fail, ask the school office for a new card.",
    vi: "Hãy chọn mật khẩu khác: dài hơn, có cả chữ và số. Mỗi lần thử đều được tính trên thẻ, nên nếu thử nhiều lần không được, hãy xin văn phòng nhà trường thẻ mới.",
    draft: true,
  },
  // The request did not reach the function, or no usable answer came back.
  "claim.error.unreachable": {
    // round 3 (Minor 13): the same words as sign-in's `error.network`
    en: "We could not reach the school's server. Check your internet connection and try again.",
    vi: "Không kết nối được tới máy chủ của trường. Hãy kiểm tra kết nối mạng rồi thử lại.",
    draft: true,
  },
  "claim.error.unreachableNext": {
    en: "Everything you typed is still here. Press Try again when the connection is back.",
    vi: "Mọi thứ bạn đã nhập vẫn còn nguyên. Hãy bấm Thử lại khi có mạng trở lại.",
    draft: true,
  },
  "claim.error.retry": { en: "Try again", vi: "Thử lại", draft: true },
  "claim.error.unknown": {
    en: "The school's system answered with a message this page does not recognise.",
    vi: "Hệ thống của trường trả lời bằng một thông báo mà trang này không nhận ra.",
    draft: true,
  },
  "claim.error.unknownNext": {
    en: "Try again in a few minutes. If it happens again, show the message below to the school office.",
    vi: "Hãy thử lại sau vài phút. Nếu vẫn bị, hãy cho văn phòng nhà trường xem thông báo bên dưới.",
    draft: true,
  },
  // The password was set, then something failed before the page could move on.
  "claim.error.savedNotSignedIn": {
    en: "Your new password is saved, but we could not sign you in automatically.",
    vi: "Mật khẩu mới của bạn đã được lưu, nhưng chưa thể tự động đăng nhập.",
    draft: true,
  },
  "claim.error.savedNotSignedInNext": {
    en: "Go to the sign-in page and sign in with the login on your card and your new password.",
    vi: "Hãy vào trang đăng nhập và đăng nhập bằng tên đăng nhập trên thẻ và mật khẩu mới.",
    draft: true,
  },

  // ---------------------------------------------------------------- not found
  "notFound.title": { en: "This page does not exist", vi: "Trang này không tồn tại", draft: true },
  "notFound.body": {
    en: "The link may be old or mistyped. Nothing has been changed.",
    vi: "Đường dẫn có thể đã cũ hoặc gõ sai. Không có gì bị thay đổi.",
    draft: true,
  },
  "notFound.address": { en: "Address", vi: "Địa chỉ", draft: true },
  "notFound.home": { en: "Go to my home page", vi: "Về trang chính", draft: true },
  "notFound.back": { en: "Go back", vi: "Quay lại", draft: true },
  "notFound.signIn": { en: "Go to sign in", vi: "Đến trang đăng nhập", draft: true },
  // C1: what the person can do next, beside the buttons
  "notFound.next": {
    en: "Your home page has everything this account can open: start from there.",
    vi: "Trang chính của bạn có mọi trang tài khoản này được mở: hãy bắt đầu từ đó.",
    draft: true,
  },
  "notFound.nextSignedOut": {
    en: "Sign in first: your home page then shows everything you can open.",
    vi: "Hãy đăng nhập trước: sau đó trang chính sẽ cho bạn thấy mọi trang bạn được mở.",
    draft: true,
  },

  // ---------------------------------------------------------------- change password (account menu)
  // C1: the dialog in English with the Vietnamese beneath, like the rest of the front door. Its rule stays the
  // 6 characters it always checked (A17: each screen states its own rule; owner's decision).
  "change.title": { en: "Change password", vi: "Đổi mật khẩu", draft: true },
  "change.sub": {
    en: "Choose a new password for the account you are signed in to.",
    vi: "Chọn mật khẩu mới cho tài khoản bạn đang đăng nhập.",
    draft: true,
  },
  "change.new": { en: "New password", vi: "Mật khẩu mới", draft: true },
  "change.confirm": { en: "Type the new password again", vi: "Nhập lại mật khẩu mới", draft: true },
  "change.submit": { en: "Change password", vi: "Đổi mật khẩu", draft: true },
  "change.busy": { en: "Changing...", vi: "Đang đổi...", draft: true },
  "change.failedNext": {
    en: "Try again. If it keeps failing, sign out, sign in again, then change it.",
    vi: "Hãy thử lại. Nếu vẫn không được, hãy đăng xuất, đăng nhập lại rồi đổi mật khẩu.",
    draft: true,
  },

  // ---------------------------------------------------------------- Aurelia AUTH round 3 (R2-AUTH)
  // The reset page opened while simply signed in (no reset link): the new-password form is not shown (item 14, G2).
  "reset.signedInTitle": { en: "You are already signed in", vi: "Bạn đã đăng nhập rồi", draft: true },
  "reset.signedInBody": {
    en: "This page is for a reset link from an email. To change this account's password, use Change password (also in the menu under your picture, at the top right).",
    vi: "Trang này dành cho đường dẫn đặt lại mật khẩu gửi qua email. Để đổi mật khẩu của tài khoản này, hãy dùng Đổi mật khẩu (cũng có trong menu dưới ảnh của bạn, ở góc trên bên phải).",
    draft: true,
  },
  // whose password the page would change, beside the account's login
  "reset.account": { en: "Account", vi: "Tài khoản", draft: true },
  "reset.toHome": { en: "Go to my home page", vi: "Về trang chủ của tôi", draft: true },

  // ---------------------------------------------------------------- Aurelia C2 (R5 Major 5): the reset page names the account
  // Above the form: the account the session holds, which is the one whose password changes (a recovery link's or the
  // signed-in person's). On a shared family phone this is how the second parent sees it is not their account.
  "reset.forAccount": {
    en: "You are signed in as {email}. The new password is for this account.",
    vi: "Bạn đang đăng nhập bằng {email}. Mật khẩu mới dành cho tài khoản này.",
    draft: true,
  },
  "reset.forThisDevice": {
    en: "The new password is for the account signed in on this device.",
    vi: "Mật khẩu mới dành cho tài khoản đang đăng nhập trên thiết bị này.",
    draft: true,
  },
  "reset.notYou": {
    en: "Not your account? Do not change it here. Go to your home page, sign out from the menu under your picture, then open your reset link again.",
    vi: "Không phải tài khoản của bạn? Đừng đổi ở đây. Hãy về trang chính, đăng xuất trong menu dưới ảnh của bạn, rồi mở lại đường dẫn đặt lại.",
    draft: true,
  },
  // The link failed while this device is signed in: the sign-in page would only send them home, so it says the way.
  "reset.expiredSignedIn": {
    en: "This device is signed in as {email}. To ask for a new link for another account, sign out first (the menu under your picture), then choose Forgot password on the sign-in page.",
    vi: "Thiết bị này đang đăng nhập bằng {email}. Để yêu cầu đường dẫn mới cho tài khoản khác, hãy đăng xuất trước (menu dưới ảnh của bạn), rồi chọn Quên mật khẩu ở trang đăng nhập.",
    draft: true,
  },
  "reset.expiredSignedInNoEmail": {
    en: "This device is signed in to an account. To ask for a new link for another account, sign out first (the menu under your picture), then choose Forgot password on the sign-in page.",
    vi: "Thiết bị này đang đăng nhập vào một tài khoản. Để yêu cầu đường dẫn mới cho tài khoản khác, hãy đăng xuất trước (menu dưới ảnh của bạn), rồi chọn Quên mật khẩu ở trang đăng nhập.",
    draft: true,
  },
  // Claim: "your earlier try may have gone through" gets its own way to sign in (Minor 10)
  "claim.signInNow": { en: "Sign in now", vi: "Đăng nhập ngay", draft: true },

  // ---------------------------------------------------------------- Aurelia C3: the reset page's account in one line
  // R6 Minor 2: above the fields, one line names the account; the way out waits behind "Not your account?", so the
  // form's submit stays in the first phone screen.
  "reset.forAccountShort": { en: "For {email}", vi: "Cho tài khoản {email}", draft: true },
  "reset.forThisDeviceShort": {
    en: "For the account signed in on this device",
    vi: "Cho tài khoản đang đăng nhập trên thiết bị này",
    draft: true,
  },
  "reset.notYouToggle": { en: "Not your account?", vi: "Không phải tài khoản của bạn?", draft: true },
  "reset.notYouSteps": {
    en: "Do not change it here. Go to your home page, sign out from the menu under your picture, then open your reset link again.",
    vi: "Đừng đổi ở đây. Hãy về trang chính, đăng xuất trong menu dưới ảnh của bạn, rồi mở lại đường dẫn đặt lại.",
    draft: true,
  },
  // QA-ENGINEERING-3 Minor 4: another tab signed in as someone else (or out) while the form was open.
  "reset.accountChanged": {
    en: "The account on this device changed to {email}. The passwords you typed were cleared. Check before you save.",
    vi: "Tài khoản trên thiết bị này đã đổi sang {email}. Mật khẩu bạn vừa nhập đã được xoá. Hãy kiểm tra trước khi lưu.",
    draft: true,
  },
  "reset.accountChangedNoEmail": {
    en: "The account on this device changed. The passwords you typed were cleared. Check before you save.",
    vi: "Tài khoản trên thiết bị này đã thay đổi. Mật khẩu bạn vừa nhập đã được xoá. Hãy kiểm tra trước khi lưu.",
    draft: true,
  },
  "reset.accountSignedOut": {
    en: "This device is no longer signed in, so no password can be changed here. The passwords you typed were cleared. Open your reset link again.",
    vi: "Thiết bị này không còn đăng nhập, nên không thể đổi mật khẩu ở đây. Mật khẩu bạn vừa nhập đã được xoá. Hãy mở lại đường dẫn đặt lại.",
    draft: true,
  },
} as const satisfies Record<string, CopyEntry>;

export type AuthCopyKey = keyof typeof authCopy;
