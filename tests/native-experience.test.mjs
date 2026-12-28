// G2/G3, pure parts and native settings (board docs/design/2026-12-25-g2-g3-de-xuat.html, Owner 28/12/2026).
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { cappedTextZoom } from "../src/app/nativeText.ts";
import { keepLesson, keepList, keptLesson, keptList, dropLesson, OFFLINE_KEY, savedDay } from "../src/library/readingOffline.ts";
import { DEFAULT_REMINDER, formatDays, formatTime, parseReminder, parseTime, platformWeekday, reminderNotifications, REMINDER_IDS } from "../src/reminder/reminderModel.ts";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("text size: capped at 130% on both phones; iOS never below 100%, Android keeps smaller sizes", () => {
  assert.equal(cappedTextZoom(2, "android"), 1.3);
  assert.equal(cappedTextZoom(1.15, "android"), 1.15);
  assert.equal(cappedTextZoom(0.85, "android"), 0.85);
  assert.equal(cappedTextZoom(3.1, "ios"), 1.3);
  assert.equal(cappedTextZoom(0.82, "ios"), 1);
  for (const bad of [0, -1, Number.NaN, undefined, "2"]) assert.equal(cappedTextZoom(bad, "ios"), null);
});

test("reminder: one inexact repeating notification per chosen day, weekdays counted from Sunday", () => {
  assert.deepEqual(DEFAULT_REMINDER, { hour: 7, minute: 0, days: [1, 3, 5] });
  assert.deepEqual([1, 6, 7].map(platformWeekday), [2, 7, 1]);
  const list = reminderNotifications({ hour: 19, minute: 5, days: [1, 7] }, "mcy-reminder");
  assert.deepEqual(list.map(item => [item.id, item.schedule.on]), [[7101, { weekday: 2, hour: 19, minute: 5 }], [7107, { weekday: 1, hour: 19, minute: 5 }]]);
  // The plugin's default (exact) opens Android's "Alarms & reminders" settings.
  assert.ok(list.every(item => item.isExactNotification === false && item.channelId === "mcy-reminder"));
  // iOS has no channel and stays silent unless a sound is named; Android takes the channel's.
  assert.ok(list.every(item => !("sound" in item)));
  assert.ok(reminderNotifications(DEFAULT_REMINDER).every(item => !("channelId" in item) && item.sound === "default"));
  assert.deepEqual(REMINDER_IDS, [7101, 7102, 7103, 7104, 7105, 7106, 7107]);
});

test("reminder: the saved choice is checked before it is used", () => {
  assert.deepEqual(parseReminder('{"hour":6,"minute":30,"days":[7,2,2,9]}'), { hour: 6, minute: 30, days: [2, 7] });
  for (const bad of [null, "", "x", "{}", '{"hour":24,"minute":0,"days":[1]}', '{"hour":7,"minute":0,"days":[]}']) assert.equal(parseReminder(bad), null);
  assert.deepEqual(parseTime("19:05"), { hour: 19, minute: 5 });
  assert.equal(parseTime(""), null);
  assert.equal(formatTime({ hour: 7, minute: 0 }), "07:00");
  assert.equal(formatDays([5, 1, 7]), "T2, T6, CN");
});

const store = new Map();
globalThis.window = { localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => { store.set(key, value); }, removeItem: key => { store.delete(key); } } };
beforeEach(() => store.clear());
const entry = (id, version = "a") => ({ id, version, title: id, steps: 1, images: "none", path: `units/${id}/${version}.json`, imageHashes: ["x"] });
const unit = (id, version = "a") => ({ id, version, title: id });

test("offline reading keeps the five most recently opened lessons", () => {
  for (const id of ["1", "2", "3", "4", "5", "6"]) keepLesson(unit(id));
  assert.equal(keptLesson("1", "a"), null);
  assert.ok(keptLesson("2", "a"));
  keepLesson(unit("2"));
  keepLesson(unit("7"));
  assert.ok(keptLesson("2", "a"), "opened again, so it is recent");
  assert.equal(keptLesson("3", "a"), null);
});

test("offline reading: a new list removes switched-off and replaced lessons, and keeps no picture list", () => {
  keepLesson(unit("kept"));
  keepLesson(unit("off"));
  keepLesson(unit("replaced"));
  keepList([entry("kept"), entry("replaced", "b")]);
  assert.ok(keptLesson("kept", "a"));
  assert.equal(keptLesson("off", "a"), null);
  assert.equal(keptLesson("replaced", "a"), null);
  assert.deepEqual(keptList().map(item => item.id), ["kept", "replaced"]);
  assert.ok(!store.get(OFFLINE_KEY).includes("imageHashes"));
  dropLesson("kept");
  assert.equal(keptLesson("kept", "a"), null);
  keepList([]);
  assert.deepEqual(keptList(), []);
});

test("offline reading survives a full or broken store", () => {
  store.set(OFFLINE_KEY, "{broken");
  assert.deepEqual(keptList(), []);
  const write = window.localStorage.setItem;
  window.localStorage.setItem = (key, value) => { if (JSON.parse(value).lessons.length > 1) throw new Error("quota"); write(key, value); };
  keepLesson(unit("old"));
  keepLesson(unit("new"));
  window.localStorage.setItem = write;
  assert.ok(keptLesson("new", "a"));
  assert.equal(keptLesson("old", "a"), null);
  assert.equal(savedDay(new Date(2026, 11, 24, 9).toISOString()), "24/12");
});

test("Android asks for no exact-alarm permission and has its own status-bar icon", () => {
  const manifest = read("android/app/src/main/AndroidManifest.xml");
  assert.match(manifest, /<uses-permission android:name="android\.permission\.SCHEDULE_EXACT_ALARM" tools:node="remove" \/>/);
  assert.doesNotMatch(manifest, /USE_EXACT_ALARM/);
  assert.ok(existsSync(new URL("../android/app/src/main/res/drawable/ic_stat_mcy.xml", import.meta.url)));
});

test("only the installed iOS app swaps the body font", () => {
  const css = read("src/prototype.css");
  assert.match(css, /:root\[data-mcy-app="ios"\] \{ --font-sans: -apple-system/);
  assert.equal([...css.matchAll(/data-mcy-app/g)].length, 1);
  assert.match(read("design-system/tokens.css"), /--font-sans: "Roboto"/);
});
