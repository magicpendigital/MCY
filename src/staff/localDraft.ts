// Wave A (Owner 29/11): a half-written lesson or course is kept on this device only, per signed-in account, until the teacher saves
// it to the server. Storage can be missing or full (private mode, old iPad): every call is wrapped and simply does nothing then.
const prefix = "mcy.staff.v1.";
const key = (userId: string, name: string) => `${prefix}${userId}.${name}`;

export function readLocal<T>(userId: string, name: string, valid: (value: unknown) => value is T): T | null {
  try {
    const raw = window.localStorage.getItem(key(userId, name));
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    return valid(value) ? value : null;
  } catch { return null; }
}

export function writeLocal(userId: string, name: string, value: unknown): boolean {
  try { window.localStorage.setItem(key(userId, name), JSON.stringify(value)); return true; } catch { return false; }
}

export function removeLocal(userId: string, name: string): void {
  try { window.localStorage.removeItem(key(userId, name)); } catch { /* storage unavailable */ }
}

// Sign-out leaves nothing of this account's drafts on a shared tablet.
export function clearLocalForUser(userId: string): void {
  try {
    const own = `${prefix}${userId}.`;
    const doomed: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) { const k = window.localStorage.key(i); if (k && k.indexOf(own) === 0) doomed.push(k); }
    doomed.forEach(k => window.localStorage.removeItem(k));
  } catch { /* storage unavailable */ }
}
