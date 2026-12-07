// electron-builder afterPack hook (owner, 7 Dec 2026: the taskbar showed a blank page for the app). Windows draws the
// taskbar button, the shortcuts and the Start entry from the icon INSIDE HEC Classroom.exe. This writes
// assets/icon.ico into the exe itself with resedit (plain JavaScript, so it works the same on any build machine)
// rather than trusting a step whose log says nothing, then checks it (scripts/check-exe-icon.cjs); the build fails if
// the exe does not hold every size.
const fs = require("node:fs");
const path = require("node:path");
const ResEdit = require("resedit");
const { describe } = require("./check-exe-icon.cjs");

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "win32") return;
  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const icoPath = path.join(__dirname, "..", "assets", "icon.ico");
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const id = groups.length ? groups[0].id : 1;
  const lang = groups.length ? groups[0].lang : 1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, id, lang, ico.icons.map((i) => i.data));
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  const got = describe(exePath)[0];
  const sizes = got ? got.icons.map((i) => i.size).sort((a, b) => a - b) : [];
  if (sizes.join(",") !== "16,24,32,48,64,128,256") throw new Error(`the exe's icon was not written (sizes: ${sizes.join(",") || "none"})`);
  console.log(`  • exe icon written  sizes=${sizes.join(",")}`);
};
