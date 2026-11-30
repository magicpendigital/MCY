// X1: what "Chia sẻ" and "Tải ảnh" do. Web: Web Share with a file when the
// browser allows it, otherwise <a download>. Android app: Capacitor Share with
// a temporary file in the app cache (removed afterwards); "Tải ảnh" writes to
// the Documents folder. The caption is only copied to the clipboard; it is
// never stored or sent anywhere by the app.

import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

export type ShareOutcome = "shared" | "cancelled" | "unsupported";
export type SaveOutcome = "saved" | "unsupported";

export function isNativeShare(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/** Copies text; resolves false when neither the Clipboard API nor the textarea fallback works. */
export async function copyText(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the textarea fallback
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(blob);
  });
}

function isAbort(error: unknown): boolean {
  const name = (error as { name?: string } | null)?.name ?? "";
  const message = String((error as { message?: string } | null)?.message ?? "").toLowerCase();
  // NotAllowedError: the browser dropped the tap (e.g. the card was still drawing). The PNG is ready now, so a
  // second tap works; showing "cannot share" would be wrong.
  return name === "AbortError" || name === "NotAllowedError" || message.includes("cancel");
}

/** True when this browser can share an image file through the system share sheet. */
export function canShareImageFile(): boolean {
  if (isNativeShare()) return true;
  if (typeof navigator === "undefined" || typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
  try {
    const probe = new File([new Uint8Array([137, 80, 78, 71])], "probe.png", { type: "image/png" });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

/**
 * Opens the system share sheet with the PNG. Must be called straight from the
 * tap (the PNG is rendered beforehand) so the browser still sees a user gesture.
 */
export async function shareImage(png: Blob, filename: string): Promise<ShareOutcome> {
  if (isNativeShare()) {
    let path: string | null = null;
    try {
      path = `share/${filename}`;
      const written = await Filesystem.writeFile({ path, data: await blobToBase64(png), directory: Directory.Cache, recursive: true });
      await Share.share({ files: [written.uri], dialogTitle: "Chia sẻ" });
      return "shared";
    } catch (error) {
      return isAbort(error) ? "cancelled" : "unsupported";
    } finally {
      if (path) {
        const toRemove = path;
        // Give the receiving app a moment to read the file before removing it.
        window.setTimeout(() => {
          Filesystem.deleteFile({ path: toRemove, directory: Directory.Cache }).catch(() => undefined);
        }, 60_000);
      }
    }
  }
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") return "unsupported";
  let file: File;
  try {
    file = new File([png], filename, { type: "image/png" });
  } catch {
    return "unsupported";
  }
  try {
    if (typeof navigator.canShare === "function" && !navigator.canShare({ files: [file] })) return "unsupported";
  } catch {
    return "unsupported";
  }
  try {
    await navigator.share({ files: [file] });
    return "shared";
  } catch (error) {
    return isAbort(error) ? "cancelled" : "unsupported";
  }
}

/** Saves the PNG: download on the web, Documents folder in the Android app. */
export async function saveImage(png: Blob, filename: string): Promise<SaveOutcome> {
  if (isNativeShare()) {
    try {
      await Filesystem.writeFile({ path: `MotChutYoga/${filename}`, data: await blobToBase64(png), directory: Directory.Documents, recursive: true });
      return "saved";
    } catch {
      return "unsupported";
    }
  }
  try {
    const anchor = document.createElement("a");
    if (!("download" in anchor)) return "unsupported";
    const url = URL.createObjectURL(png);
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = "noopener";
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return "saved";
  } catch {
    return "unsupported";
  }
}

/** "mot-chut-yoga-2026-11-29.png" */
export function shareFilename(day: string, kind: "s1" | "s2"): string {
  return `mot-chut-yoga-${kind === "s2" ? "tuan-" : ""}${day}.png`;
}

export type InviteOutcome = "shared" | "copied" | "cancelled" | "failed";

/**
 * X2 "Rủ bạn tập cùng": the system share sheet with the invite text and link when there is one, otherwise both are
 * copied. Called straight from the tap (nothing is awaited first) so the browser still sees the gesture.
 */
export async function shareInviteLink(message: string, url: string): Promise<InviteOutcome> {
  if (isNativeShare()) {
    try {
      await Share.share({ text: message, url, dialogTitle: "Rủ bạn tập cùng" });
      return "shared";
    } catch (error) {
      if (isAbort(error)) return "cancelled";
    }
  } else if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ text: message, url });
      return "shared";
    } catch (error) {
      // Only a real cancel stops here. A refused share (NotAllowedError) falls back to copying, so the tap never does nothing.
      const name = (error as { name?: string } | null)?.name ?? "";
      if (name === "AbortError") return "cancelled";
    }
  }
  return (await copyText(`${message}\n${url}`)) ? "copied" : "failed";
}
