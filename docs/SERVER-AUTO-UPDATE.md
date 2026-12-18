# Automatic server updates (GitHub > Apps Script)

**What it does.** Every time a newer `Code.gs` is uploaded to GitHub, the "Update the server" workflow
(`.github/workflows/server.yml`) runs the tests, then puts the new code into the LUNA Apps Script project, saves a
new version and moves the **same** web-app deployment to it. The server address stays the same, so phones and
computers need no change. Staff keep the old version until the very last step, so a failure halfway changes nothing.

**Why not the server's own hourly update?** `serverAutoUpdate` in `Code.gs` asks Google's Apps Script API from inside
the script. Google blocks that for this project (Dec 14: "Missing or blocked permissions"), because the hidden Google
Cloud project behind the script does not allow the API. GitHub calls the same API from outside, signed in through
Google's own `clasp` tool, which is allowed.

**Safety checks** (`.github/scripts/deploy-server.js`)
- Only the server file is replaced; other files and the project's own `appsscript.json` stay as they are.
- If a new release needs a Google permission the server does not have yet, it stops and says so, instead of
  breaking the live server. That release is then updated by hand once.
- It updates only when `Code.gs` has a newer `VERSION` than the live server.
- After the update it asks the server for its version and reports what it answered.

## One-time setup (about 15 minutes, on the Mac)

1. **Apps Script API.** Open https://script.google.com/home/usersettings with the Google account that owns the LUNA
   Sheet and check that **Google Apps Script API** is **On**.
2. **Script ID.** Open the LUNA Google Sheet > **Extensions** > **Apps Script** > the gear icon (**Project Settings**)
   on the left. Under **IDs**, click **Copy** next to **Script ID**.
3. **First secret.** On GitHub open the luna-ops repo > **Settings** > **Secrets and variables** > **Actions** >
   **New repository secret**. Name: `LUNA_SCRIPT_ID`. Paste the Script ID. **Add secret**.
4. **Node.js.** In Terminal type `node --version`. If it shows a version, skip to step 5. If not, download the
   **LTS** installer from https://nodejs.org, open it and click through.
5. **Sign in clasp.** In Terminal type `npx @google/clasp login` and press Return (answer `y` if it asks to install).
   A browser page opens: choose the Google account that owns the LUNA Sheet and click **Allow**.
6. **Copy the sign-in.** In Terminal type `cat ~/.clasprc.json | pbcopy` and press Return. Nothing shows; it is
   now copied.
7. **Second secret.** Back on GitHub: **New repository secret**. Name: `CLASPRC_JSON`. Paste. **Add secret**.
8. **Test.** GitHub > **Actions** > **Update the server** > **Run workflow**, tick **Only check**, **Run workflow**.
   A green tick means everything works and nothing was changed. Run it again without the tick to update now.

From then on every release updates the server by itself within a few minutes. The result of each run is on the
Actions tab (green tick or red cross with the reason and what to do).

**Notes**
- The `CLASPRC_JSON` secret is a Google sign-in that can change Apps Script projects. GitHub never shows it again,
  even to you. To cut it off at any time: https://myaccount.google.com/connections > clasp > remove access.
- Only one deployment should move? Add a repository *variable* (not secret) `LUNA_DEPLOYMENT_ID` with its ID
  (Deploy > Manage deployments). By default every versioned deployment moves, like the server's own update did.
