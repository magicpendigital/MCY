export const SESSION_RESTORE_RETRY_EVENT = "mcy:retry-session-restore";
// A guest launch skips auth start-up; signing in on the same page announces itself so hydration starts.
export const AUTH_SIGN_IN_EVENT = "mcy:auth-signed-in";
// X0: the check-in footer's "Chỉ ghi lại" asks the check-in screen, which owns the save state and its errors, to save.
export const CHECKIN_SAVE_EVENT = "mcy:checkin-save";
// D1-1: "Xem bài học" asks the check-in screen first; the screen cancels the event when it saves before opening Khám phá.
export const CHECKIN_LESSONS_EVENT = "mcy:checkin-lessons";
