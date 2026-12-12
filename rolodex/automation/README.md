# Project Rolodex automation

Tally remains the source of truth. A private Apps Script project checks the form once a minute, emails new completed responses to `kaazgarrett@gmail.com`, and serves an aggregate count to the website. Email includes the current total and completions in the past 24 hours and seven days. Existing completed questionnaires are counted immediately. Email starts with new submissions after installation.

## Set up

1. In the Tally account with access to Project Rolodex, create a [Tally API key](https://tally.so/settings/api-keys).
2. Create a [standalone Apps Script project](https://script.google.com/home/projects/create) in Kaaz’s Google account. Paste `Code.gs` into the editor. In Project Settings → Script Properties, add `TALLY_API_KEY` with the key from step 1. Store the key only in the private project’s Script Properties.
3. Run `installRolodex` in the editor and approve the requested Google permissions. The function reads the current count and installs the scheduled sync. Re-running it preserves the email cursor.
4. Deploy as a [web app](https://developers.google.com/apps-script/guides/web), using **Execute as me** and **Anyone** for access. The web app exposes only the completed count and its last refresh time. Open the deployment’s `/exec` URL while signed out to verify it returns JSON.
5. Put that public `/exec` URL in the `data-stats-url` attribute in `rolodex/index.html` and publish the site. Check that the dial shows the same completed count as Tally.
6. Submit a clearly labeled test using the published form. Check that the count increases and that Kaaz receives one email with the answers and updated statistics. Remove the test from Tally afterward so the next sync restores the real total.

Keep the Apps Script project private. Its stored state contains only the API key, the public count snapshot, and a cursor with submission IDs from the most recent timestamp processed. The script reads the answers from Tally for email delivery. If Google’s mail quota is reached, remaining responses are retried when quota returns. Tally will continue to accept and store responses while automation is offline.
