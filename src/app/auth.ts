import { authRedirectUrl, getSupabaseClient } from "../backend/supabase";
import { NATIVE_AUTH_PENDING_KEY, nativeAuthCodeFromCallback } from "../backend/nativeAuth";

export async function handleNativeAuthUrl(url: string) {
  const client = await getSupabaseClient();
  if (!client) return;
  const code = nativeAuthCodeFromCallback(
    url,
    authRedirectUrl(),
    window.localStorage.getItem(NATIVE_AUTH_PENDING_KEY),
  );
  if (!code) return;
  const { error } = await client.auth.exchangeCodeForSession(code);
  if (error) throw error;
  window.localStorage.removeItem(NATIVE_AUTH_PENDING_KEY);
}
/** The provider's own text is never shown; it only picks the sentence. */
export function authErrorMessage(cause: unknown, fallback: string) {
  const error = cause && typeof cause === "object" ? cause as { message?: unknown; code?: unknown; status?: unknown } : {};
  const message = typeof error.message === "string" ? error.message : "";
  if (/rate.?limit|too many requests|over_email_send_rate_limit/i.test(message)) {
    return "Dịch vụ email đang tạm giới hạn yêu cầu. Hãy dùng email mới nhất đã gửi và tránh bấm gửi lại liên tục. Nếu liên kết hết hạn, chờ giới hạn hồi hoặc cấu hình SMTP riêng để tiếp tục kiểm thử.";
  }
  // Refusals whose text does not say "rate limit" ("you can only request this after 42 seconds").
  if (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit" || error.status === 429) {
    return "Có quá nhiều yêu cầu đăng nhập. Hãy chờ một lúc trước khi thử lại; chưa có email mới được gửi.";
  }
  return fallback;
}
