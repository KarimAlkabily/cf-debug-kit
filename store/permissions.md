# Permission justifications

The extension requests one host permission and no API permissions.

## Host permission: `https://codeforces.com/*submission/*` and `https://*.codeforces.com/*submission/*`

Why it is needed: the extension's only job is to display data Codeforces already puts on a submission page. It reads that page's DOM (the verdict block and the test detail boxes) to build the panel, and when the user presses "Load the failing test" it clicks the page's own "Click to see test details" link so the user does not have to. That link triggers the same request Codeforces makes when a user clicks it themselves.

Why it is narrow: the match pattern only covers submission pages (`*submission/*`). The extension does nothing on the rest of Codeforces, and the content script returns immediately if the page has no submission table.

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
