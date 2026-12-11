# Certification notes

Copy this into the "Notes for certification" field. It is written for the reviewer.

## What the extension is
CF Debug Kit is a small debugging aid for competitive programmers who use Codeforces. On a Codeforces submission page whose verdict is a failure, it shows a panel with the test that failed.

## Where it runs
Only on Codeforces submission pages: `https://codeforces.com/*submission/*` and `https://*.codeforces.com/*submission/*`. The content script returns immediately on every other page. There is no background worker, no popup, no options page.

## How to test it in two minutes
1. Open any Codeforces submission that failed, for example one of your own with a wrong answer. Submission pages are public.
2. The panel appears under the submission table, with the verdict in its header and a button "Load the failing test".
3. Click the button. It clicks Codeforces' own "Click to see test details" link, which is the same request the site makes when a user clicks it, then renders the input, the jury answer, a token diff and download buttons.
4. Copy buttons and the .in / .out downloads work from that panel.

If the submission you open has no test details available, the panel says so instead of showing empty blocks.

## What it never does
- It never submits code. There is no code path that posts to `/submit`, and no automation of the submit form.
- It makes no network requests of its own. The only request is the one Codeforces makes when its own "Click to see test details" link is clicked.
- It stores nothing: no chrome.storage, no cookies, no localStorage, no remote storage. No analytics or telemetry.
- It loads no remote code. Everything is in the package.

## Permissions
One host permission, submission pages only, justified in store/edge/privacy-answers.md. No API permissions are requested.

## About the visible truncation warning
Codeforces itself truncates the test data it sends to the browser at roughly 400 characters without marking it. The panel detects the cut and labels those blocks "possibly cut off" and names downloads .PARTIAL. This is a feature of the extension, not an error, and the wording is deliberate so a user cannot mistake a partial file for a complete test.
