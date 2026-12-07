// Checks the icon inside the built HEC Classroom.exe (owner, 7 Dec 2026: the taskbar showed a blank page). Windows
// draws a pinned or running app's taskbar button, its shortcuts and Start entry from the exe's OWN icon resource, not
// from the window's icon, so a missing or unreadable one shows as a blank page there while the tray (which loads
// assets/icon.ico at run time) looks right. Fails the build unless the exe holds the app's icon group with every size
// from 16 to 256 px, small sizes as plain bitmaps that carry their 1-bit AND mask (1.0.15 had none, and Windows drew
// a blank page on the taskbar and Start menu). Prints what it found.
//   node scripts/check-exe-icon.cjs "dist/win-unpacked/HEC Classroom.exe" [assets/icon.ico]
const fs = require("node:fs");
const ResEdit = require("resedit");

function describe(exePath) {
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const icons = new Map(res.entries.filter((e) => e.type === 3).map((e) => [e.id, Buffer.from(e.bin)]));
  return groups.map((g) => ({
    id: g.id,
    lang: g.lang,
    icons: g.icons.map((i) => {
      const bin = icons.get(i.iconID);
      const png = !!bin && bin.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      const size = i.width || 256;
      let mask = null;
      if (bin && !png && bin.length >= 40) {
        const w = bin.readInt32LE(4), h2 = bin.readInt32LE(8), bpp = bin.readUInt16LE(14);
        const want = 40 + w * w * (bpp / 8) + Math.ceil(w / 32) * 4 * w;
        mask = h2 === w * 2 && bin.length >= want;
      }
      return { size, bits: i.bitCount, bytes: bin ? bin.length : 0, png, mask };
    }),
  }));
}

if (require.main === module) {
  const [exePath] = process.argv.slice(2);
  const groups = describe(exePath);
  console.log(JSON.stringify(groups, null, 1));
  const first = groups[0];
  const want = [16, 24, 32, 48, 64, 128, 256];
  const problems = [];
  if (!first) problems.push("the exe holds no icon at all");
  else {
    const sizes = first.icons.map((i) => i.size);
    for (const s of want) if (!sizes.includes(s)) problems.push(`no ${s} px icon`);
    for (const i of first.icons) {
      if (!i.bytes) problems.push(`${i.size} px icon has no data`);
      if (i.size < 256 && i.png) problems.push(`${i.size} px icon is PNG (Windows draws small PNG icons blank in places)`);
      if (!i.png && i.mask === false) problems.push(`${i.size} px bitmap has no AND mask (Windows shell draws it blank)`);
    }
  }
  if (problems.length) { console.error(`exe icon check FAILED: ${problems.join("; ")}`); process.exit(1); }
  console.log("exe icon check passed");
}

module.exports = { describe };
