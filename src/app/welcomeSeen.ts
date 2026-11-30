// K0 HV-07 (Owner 30/11): the welcome screen shows on the first open only. After the learner has chosen a way in
// (guest, create account, sign in) once, later opens start on Hôm nay. Device-local true/false only, no identity.
// Clearing app data shows the welcome again, which is harmless.
const KEY = "mcy.welcomeSeen.v1";

function storage(): Storage | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

export function hasSeenWelcome(): boolean {
  try { return storage()?.getItem(KEY) === "1"; } catch { return false; }
}

export function markWelcomeSeen(): void {
  try { storage()?.setItem(KEY, "1"); } catch { /* the welcome simply shows again next time */ }
}
