// Puts the newest Code.gs into the LUNA Apps Script project and moves the SAME web-app deployment to it,
// so the server address in every app stays the same. Run by .github/workflows/server.yml on every upload.
//
// Safe by design:
// - Only the server file (the one with `var VERSION = "`) is replaced. Every other file in the project stays as it is.
// - The project's own appsscript.json (time zone, web-app access) is kept. If the new code needs a Google permission
//   the server does not have yet, it stops and says so, instead of breaking the live server.
// - Staff keep using the old version until the very last step (moving the deployment), so a failure halfway
//   changes nothing they see.
// - It only updates when Code.gs has a newer VERSION than the live server (unless "force" is chosen).
//
// Needs (GitHub > Settings > Secrets and variables > Actions):
//   LUNA_SCRIPT_ID     Apps Script > Project Settings > Script ID
//   CLASPRC_JSON       the whole ~/.clasprc.json file made by `npx @google/clasp login`
// Optional: LUNA_DEPLOYMENT_ID (only move this deployment; by default every versioned deployment moves),
//           DRY_RUN=1 (check everything, change nothing), FORCE=1 (update even when versions are equal).
"use strict";
const fs = require("fs"), path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const TOKEN_URL = process.env.LUNA_TOKEN_URL || "https://oauth2.googleapis.com/token";      // overridable for tests only
const API = (process.env.LUNA_API_BASE || "https://script.googleapis.com") + "/v1/projects/";
const env = k => String(process.env[k] || "").trim();
const DRY = env("DRY_RUN") === "1" || env("DRY_RUN") === "true", FORCE = env("FORCE") === "1" || env("FORCE") === "true";
const lines = [];
const say = s => { console.log(s); lines.push(s); };
const fail = (s, hint) => { const e = new Error(s); e.hint = hint; throw e; };
const verOf = s => (String(s || "").match(/^var VERSION = "([^"]+)"/m) || [])[1];
const verNum = v => { const p = String(v || "0").split("."); return (+p[0] || 0) * 1e6 + (+p[1] || 0) * 1e3 + (+p[2] || 0); };

function creds() {
  const raw = env("CLASPRC_JSON");
  if (!raw) fail("The CLASPRC_JSON secret is missing.", "Add it in GitHub: Settings > Secrets and variables > Actions.");
  let j; try { j = JSON.parse(raw); } catch (e) {
    // Say what it looks like (never the value itself), so the fix is clear.
    const looks = /^[\w-]{30,80}$/.test(raw) ? "It looks like the Script ID, not the clasp sign-in." :
      raw[0] !== "{" ? "It does not start with {." : raw.slice(-1) !== "}" ? "It does not end with }, so part of it is missing." : "";
    fail("The CLASPRC_JSON secret is not the clasp sign-in file (" + raw.length + " characters). " + looks,
      "In Terminal run: cat ~/.clasprc.json | pbcopy  then paste it as the new value of CLASPRC_JSON (GitHub > Settings > Secrets > Actions > CLASPRC_JSON > Update).");
  }
  let c = j.tokens && (j.tokens.default || Object.values(j.tokens).find(Boolean));            // clasp 3
  if (!c && j.token && j.oauth2ClientSettings) c = Object.assign({}, j.token, { client_id: j.oauth2ClientSettings.clientId, client_secret: j.oauth2ClientSettings.clientSecret }); // clasp 2
  if (!c || !c.refresh_token || !c.client_id) fail("CLASPRC_JSON has no usable sign-in.", "Run `npx @google/clasp login` again and copy the new ~/.clasprc.json.");
  return c;
}

async function http(method, url, token, body) {
  const r = await fetch(url, { method, headers: Object.assign({ Authorization: "Bearer " + token }, body ? { "Content-Type": "application/json" } : {}), body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  if (!r.ok) {
    let hint;
    if (r.status === 401) hint = "The Google sign-in in CLASPRC_JSON has expired or was removed. Run `npx @google/clasp login` again and update the secret.";
    else if (r.status === 403 && /usersettings|Apps Script API/i.test(t)) hint = "Switch on the Google Apps Script API at https://script.google.com/home/usersettings (same Google account).";
    else if (r.status === 403 || r.status === 404) hint = "Check LUNA_SCRIPT_ID, and that clasp was signed in with the Google account that owns the LUNA Sheet.";
    fail(method.toUpperCase() + " " + url.replace(/^https?:\/\/[^/]+/, "") + " answered " + r.status + ": " + t.slice(0, 300), hint);
  }
  return t ? JSON.parse(t) : {};
}

async function accessToken(c) {
  const r = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: c.refresh_token, client_id: c.client_id, client_secret: c.client_secret || "" }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) fail("Google refused the saved sign-in (" + r.status + " " + (j.error || "") + ").", "Run `npx @google/clasp login` again and update the CLASPRC_JSON secret.");
  return j.access_token;
}

async function main() {
  const sid = env("LUNA_SCRIPT_ID");
  if (!sid) fail("The LUNA_SCRIPT_ID secret is missing.", "Apps Script > Project Settings (gear icon) > Script ID. Add it in GitHub as LUNA_SCRIPT_ID.");
  const code = fs.readFileSync(path.join(ROOT, "Code.gs"), "utf8"), nv = verOf(code);
  if (!nv || code.indexOf("function doPost(") < 0) fail("Code.gs in the repository does not look like the LUNA server.");
  const repoMan = JSON.parse(fs.readFileSync(path.join(ROOT, "appsscript.json"), "utf8"));

  const token = await accessToken(creds());
  const base = API + encodeURIComponent(sid);
  const cur = await http("get", base + "/content", token);
  const files = cur.files || [];
  const srv = files.filter(f => f.type === "SERVER_JS" && /^var VERSION = "/m.test(f.source || ""));
  if (srv.length !== 1) fail("Found " + srv.length + " server files with `var VERSION` in the Apps Script project (expected 1).", "Check LUNA_SCRIPT_ID points at the LUNA server project.");
  const live = verOf(srv[0].source);
  say("Live server: " + live + " (file " + srv[0].name + ") · GitHub: " + nv);
  if (!FORCE && verNum(nv) <= verNum(live)) { say("Already up to date. Nothing changed."); return { changed: false }; }

  // Permissions: never add a scope silently. The live server runs as the owner with the permissions he allowed;
  // a new scope would make it fail until he allows it in the editor.
  const manFile = files.find(f => f.type === "JSON" && f.name === "appsscript");
  const liveMan = manFile ? JSON.parse(manFile.source) : {};
  // The two script.* scopes are used only by the server's own hourly self-update (which Google blocks for this
  // project), so a server without them still works; they never stop this update.
  const SELF_UPDATE_ONLY = ["https://www.googleapis.com/auth/script.projects", "https://www.googleapis.com/auth/script.deployments"];
  const have = liveMan.oauthScopes || [], need = (repoMan.oauthScopes || []).filter(s => have.indexOf(s) < 0 && SELF_UPDATE_ONLY.indexOf(s) < 0);
  if (need.length) fail("Version " + nv + " needs Google permission(s) the server does not have yet: " + need.join(", "),
    "Do this one update by hand (paste Code.gs and appsscript.json, Run setup, allow access, Deploy > New version). Later releases update by themselves again.");

  const newFiles = files.map(f => f === srv[0] ? { name: f.name, type: f.type, source: code } : { name: f.name, type: f.type, source: f.source });
  let deps = ((await http("get", base + "/deployments", token)).deployments || []).filter(d => d.deploymentConfig && d.deploymentConfig.versionNumber);
  const only = env("LUNA_DEPLOYMENT_ID");
  if (only) deps = deps.filter(d => d.deploymentId === only);
  if (!deps.length) fail(only ? "Deployment " + only + " was not found." : "The project has no web-app deployment to move.", "Check Deploy > Manage deployments in Apps Script.");
  deps.forEach(d => say("Deployment " + d.deploymentId.slice(0, 12) + "… now on version " + d.deploymentConfig.versionNumber));

  if (DRY) { say("Dry run: everything checks out. Nothing was changed."); return { changed: false, dry: true }; }

  await http("put", base + "/content", token, { files: newFiles });
  const sha = env("GITHUB_SHA").slice(0, 7);
  const ver = await http("post", base + "/versions", token, { description: "LUNA " + nv + " (GitHub auto-update" + (sha ? " " + sha : "") + ")" });
  say("Saved as Apps Script version " + ver.versionNumber);
  for (const d of deps) {
    await http("put", base + "/deployments/" + d.deploymentId, token,
      { deploymentConfig: { scriptId: sid, versionNumber: ver.versionNumber, manifestFileName: "appsscript", description: "LUNA " + nv } });
    say("Moved deployment " + d.deploymentId.slice(0, 12) + "… to version " + ver.versionNumber + " (same address)");
  }

  // Check: the web app itself now answers with the new version.
  const urls = deps.map(d => ((d.entryPoints || []).find(e => e.entryPointType === "WEB_APP") || {}).webApp).filter(Boolean).map(w => w.url);
  for (const u of urls) {
    let v = "";
    for (let i = 0; i < 6 && v !== nv; i++) {
      try { const r = await fetch(u, { redirect: "follow" }); v = (await r.json()).v || ""; } catch (e) { v = ""; }
      if (v !== nv) await new Promise(r => setTimeout(r, 5000));
    }
    if (v === nv) say("The server answers " + v + ". Done.");
    else say("Updated, but the web app did not answer " + nv + " yet (got " + (v || "nothing") + "). Open the app and check Admin > Online updates.");
  }
  return { changed: true, version: ver.versionNumber };
}

main().then(() => finish(0)).catch(e => { say("FAILED: " + e.message); if (e.hint) say("What to do: " + e.hint); finish(1); });
function finish(code) {
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, "### LUNA server update\n\n" + lines.map(l => "- " + l).join("\n") + "\n");
  process.exitCode = code;
}
