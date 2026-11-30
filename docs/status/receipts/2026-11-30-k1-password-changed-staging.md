# Receipt — K1: `password_changed` notification ON (mcy-staging), 30/11/2026

- **Owner request:** 30/11/2026, "Có bật thư báo mật khẩu đã đổi" (decision 2 of the K1 plan), confirmed again in "Duyệt, làm K1".
- **Target:** Supabase project `mhumbczqrzutdnraafhs` (mcy-staging). Only one property changed.
- **Method:** Supabase CLI 3.4.0, `config push --remote=<ref> --yes` from a scratch workdir whose `config.toml` declares only
  `[auth.email.notification.password_changed] enabled = true`. The CLI leaves undeclared properties unchanged
  (its help text and the push output say so: "19 remote properties are not declared … and were left unchanged").
- **Before (`config diff`):** declared changes = 1 (`auth.email.notification.password_changed.enabled`: remote `false` → local `true`);
  undeclared differences = 19, hash `8da4c40d7e99ea27`.
- **Push:** exit 0; Auth service updated with that one path; DB and Storage config "up to date".
- **After (`config diff`):** declared changes = 0; undeclared differences = 19, same hash `8da4c40d7e99ea27`, so the redirect
  allowlist (18 URLs), SMTP, templates and the other six notification switches are unchanged.
- **Repo:** `supabase/config.toml` now records `enabled = true` for this notification only. The other six stay OFF (not declared).
- **Not checked (CHƯA CHẠY):** a real password change on staging and the arrival of the email in an inbox.
- **Rollback:** the same scratch workdir with `enabled = false`, `config diff`, then `config push`.
