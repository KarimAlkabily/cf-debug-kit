# Permission justifications

The extension requests one host permission and no API permissions.

## Host permission: `https://codeforces.com/*` pages of the site the extension works on

The manifest matches submission pages (`*submission/*`), the submissions lists (`/submissions/*`, `/contest/*`, `/gym/*`, `/group/*`, `/problemset/status*`) and the mirrored `*.codeforces.com` submission pages.

Why it is needed: the extension's only job is to display data Codeforces already puts on a submission page. It reads that page's DOM (the verdict block and the test detail boxes) to build the panel, and when the user presses "Load the failing test" it clicks the page's own "Click to see test details" link so the user does not have to. That link triggers the same request Codeforces makes when a user clicks it themselves.

Why it is narrow: every match is on codeforces.com, and the content script acts on two page shapes only. On a submission page it draws the panel; on a submissions list it adds one small `debug` link to each of the user's own rows, and one in the source popup, so the full submission page can be opened in one click. On any other page of the site the script finds neither shape and does nothing.

## API permissions

None. The manifest requests no `permissions` and no `host_permissions` beyond the content script match above.

- No `storage`: nothing is saved between page loads.
- No `tabs`, `scripting` or `activeTab`: the extension never touches other tabs.
- No `downloads`: the .in / .out files are saved with a blob URL and a synthetic link click.
- No `clipboardWrite`: copy buttons use `navigator.clipboard` with a `document.execCommand` fallback on the page itself.

## Remote code

None. Every line of JavaScript ships inside the package; nothing is fetched or evaluated at runtime.

## Data collection

None. No analytics, no telemetry, no external requests, no accounts.
