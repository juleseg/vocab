// Étape 99 : génère /changelog.json (lu par le dashboard nuagepean) depuis js/changelog.js.
// Format : [{ version: <int>, notes: { ko, fr, en } }], la plus récente en premier ; une ligne par nouveauté (texte simple).
// Lancé par .github/workflows/changelog-json.yml à chaque changement de js/changelog.js sur main (ou à la main : node .github/scripts/changelog-json.mjs).
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";
const ctx = { App: {} };
vm.runInNewContext(readFileSync("js/changelog.js", "utf8") + "\nApp.CHANGELOG = CHANGELOG;", ctx);
const clean = s => String(s ?? "").replace(/\s+/g, " ").trim();
const out = ctx.App.CHANGELOG.map(e => ({
  version: parseInt(e.version, 10),
  notes: Object.fromEntries(["ko", "fr", "en"].map(l => [l, (e.points?.[l] ?? []).map(clean).filter(Boolean).join("\n")]))
})).filter(e => Number.isInteger(e.version));
writeFileSync("changelog.json", JSON.stringify(out, null, 1) + "\n");
console.log("changelog.json : " + out.length + " versions, dernière " + (out[0] && out[0].version));
