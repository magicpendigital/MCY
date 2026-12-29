// The iOS project cannot be built on the team's machines, so the settings a store upload depends on are locked here.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const plist = read("ios/App/App/Info.plist");
const project = read("ios/App/App.xcodeproj/project.pbxproj");
const value = key => plist.match(new RegExp(`<key>${key}</key>\\s*<(?:string>([^<]*)</string|(true|false)/)`))?.slice(1).find(Boolean);

test("iOS 1.0 is iPhone only, Vietnamese, light appearance, arm64", () => {
  assert.equal([...project.matchAll(/TARGETED_DEVICE_FAMILY = ([^;]+);/g)].every(match => match[1] === "1"), true);
  assert.equal(value("CFBundleDevelopmentRegion"), "vi");
  assert.equal(value("UIUserInterfaceStyle"), "Light");
  assert.match(plist, /<key>UIRequiredDeviceCapabilities<\/key>\s*<array>\s*<string>arm64<\/string>/);
  assert.doesNotMatch(plist, /~ipad/);
});

test("the share card photo has camera and photo-library reasons, so iOS does not kill the app", () => {
  // <input type="file" accept="image/*"> offers "Take Photo"; saving the card offers "Save Image".
  assert.ok(value("NSCameraUsageDescription")?.length > 10);
  assert.ok(value("NSPhotoLibraryAddUsageDescription")?.length > 10);
});

test("a downloaded share card can be found in the Files app", () => {
  // saveImage() writes it to Documents and says it is saved; without these keys iOS shows that folder to nobody.
  assert.equal(value("UIFileSharingEnabled"), "true");
  assert.equal(value("LSSupportsOpeningDocumentsInPlace"), "true");
  // Everything in Documents becomes visible to the person, so only the share card may be written there.
  assert.equal(read("src/share/shareActions.ts").match(/Directory\.Documents/g).length, 1);
});

test("the privacy manifest is bundled and declares no tracking", () => {
  const manifest = read("ios/App/App/PrivacyInfo.xcprivacy");
  assert.match(manifest, /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
  assert.match(manifest, /NSPrivacyAccessedAPICategoryFileTimestamp/);
  assert.match(project, /PrivacyInfo\.xcprivacy in Resources \*\/,/);
});

test("saved lessons synced to an account make product interaction linked data", () => {
  const entry = read("ios/App/App/PrivacyInfo.xcprivacy").split("<dict>").find(part => part.includes("NSPrivacyCollectedDataTypeProductInteraction"));
  assert.match(entry, /<key>NSPrivacyCollectedDataTypeLinked<\/key>\s*<true\/>/);
  assert.match(entry, /PurposeAppFunctionality/);
});

test("every Capacitor plugin in package.json is linked into the iOS package", () => {
  const swift = read("ios/App/CapApp-SPM/Package.swift");
  const { dependencies } = JSON.parse(read("package.json"));
  const platform = new Set(["@capacitor/android", "@capacitor/core", "@capacitor/ios"]);
  for (const name of Object.keys(dependencies).filter(name => name.startsWith("@capacitor/") && !platform.has(name))) {
    assert.ok(swift.includes(`node_modules/${name}"`), `${name} is missing from Package.swift: run npx cap sync ios`);
  }
  assert.doesNotMatch(swift, /\\/, "Package.swift paths must use forward slashes (cap sync on Windows)");
});

test("the simulator workflow rehearses the TestFlight gate and device archive", () => {
  const simulator = read(".github/workflows/ios-simulator.yml"), testflight = read(".github/workflows/ios-testflight.yml");
  for (const workflow of [simulator, testflight]) {
    for (const command of ["npm run check:ios15", "node scripts/check-legal-placeholders.mjs", "npx cap sync ios", "bash scripts/ios-archive.sh "]) {
      assert.ok(workflow.includes(command), `missing: ${command}`);
    }
  }
  // The build number stays the run number, as the release ledger records it.
  assert.match(testflight, /<key>manageAppVersionAndBuildNumber<\/key><false\/>/);
});

test("the CI probe page is never part of the app", () => {
  assert.doesNotMatch(read("index.html"), /ios-probe/);
  assert.doesNotMatch(read("capacitor.config.ts"), /ios-probe/);
});

test("the Android launcher icon has a themed layer", () => {
  for (const name of ["ic_launcher", "ic_launcher_round"]) {
    assert.match(read(`android/app/src/main/res/mipmap-anydpi-v26/${name}.xml`), /<monochrome android:drawable="@drawable\/ic_launcher_monochrome"\/>/);
  }
});
