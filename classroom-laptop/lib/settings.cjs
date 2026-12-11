// The app's own settings, in its user-data folder (settings.json). Nothing secret here.
const fs = require("node:fs");

const DEFAULTS = {
  /** The website the window shows. Teachers, students and families keep using it in any browser too. */
  site: "https://user.hanoienglish.com",
  startWithWindows: true,
  /** While busy and on power, closing the lid does nothing (lib/power.cjs). */
  keepRunningLidClosed: true,
  /** Run the reception TV helper here (lib/tvHelper.cjs); null = on when this computer has its settings. */
  tvHelper: null,
  /** The printer lesson papers go to, by its Windows name (lib/printing.cjs); null = the club's own queue if there. */
  printer: null,
  /** The "keeps running in the tray" notice was shown once. */
  trayHintShown: false,
};

function loadSettings(file) {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(file, "utf8")) || {}; } catch { /* first run */ }
  return { ...DEFAULTS, ...saved };
}

function saveSettings(file, s) {
  try { fs.writeFileSync(file, JSON.stringify(s, null, 2)); } catch { /* read-only profile: kept in memory */ }
}

/** Pure: is this URL the website (same origin as `site`)? Everything else opens in the normal browser. */
function sameSite(url, site) {
  try { return new URL(url).origin === new URL(site).origin; } catch { return false; }
}

/**
 * Pure: may this link leave the app for Windows to open (security review, 12 Dec 2026)? Only a web page, an e-mail or a
 * phone number. Windows hands any other scheme to whatever program claims it (file:, search-ms:, ms-*:, a share's
 * \\server path), so a link on a page, or in a file someone uploaded, could start a program on the classroom laptop.
 */
function externalOk(url) {
  try { return ["https:", "http:", "mailto:", "tel:"].includes(new URL(url).protocol); } catch { return false; }
}

module.exports = { DEFAULTS, loadSettings, saveSettings, sameSite, externalOk };
