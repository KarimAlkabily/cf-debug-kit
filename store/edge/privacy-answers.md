# Partner Center privacy answers

## Does the extension collect or transmit personal data?
No. Select "No" for every data category Partner Center lists (personally identifiable information, health, financial and payment, authentication, personal communications, location, web history, user activity, website content).

What the extension does with website content: it reads the Codeforces submission page already open in the tab, in memory, to draw its panel. That text is never stored, never logged, never sent anywhere, and disappears when the page is closed. There is no server, no analytics, no telemetry, no account and no third party.

## Privacy policy URL
https://github.com/KarimAlkabily/cf-debug-kit/blob/main/PRIVACY.md

The same statement is in the repository as PRIVACY.md and is linked from the README.

## Permissions justification
Host permission on codeforces.com submission pages and submissions lists (manifest: `*submission/*`, `/submissions/*`, `/contest/*`, `/gym/*`, `/group/*`, `/problemset/status*`, plus the `*.codeforces.com` submission pages):

The extension's entire function is to display data Codeforces already puts on a submission page. It reads that page's DOM (the verdict and the test detail boxes) to build the panel, and when the user presses "Load the failing test" it clicks the page's own "Click to see test details" link, which triggers the same request Codeforces makes when the user clicks it. The script acts on two page shapes only: a submission page (draws the panel) and a submissions list (adds one small "debug" link to the user's own rows and to the source popup, so the full submission page opens in one click). On any other page it finds neither and does nothing.

API permissions: none requested. No storage, tabs, scripting, activeTab, downloads or clipboardWrite. The .in/.out downloads use a blob URL and a synthetic link click, and the copy buttons use navigator.clipboard with a document.execCommand fallback.

Remote code: none. All JavaScript ships inside the package.

## Data collection disclosure
No data collected, no data sold, no data transferred to third parties, no data used for purposes unrelated to the single purpose.
