# Privacy

CF Debug Kit stores nothing, sends nothing, and never submits code.

- **What it reads.** The Codeforces page you have open: on a submission page, the verdict and the test details Codeforces shows there; on a submissions list, the table so it can put a link on your own rows. Nothing else on Codeforces, and no other website.
- **What it stores.** Nothing. No `chrome.storage`, no cookies, no localStorage, no accounts. The panel lives in the page's memory and disappears when you leave the page.
- **What it sends.** Nothing. The extension makes no network requests of its own and contacts no server. The only request that happens is the one Codeforces itself makes when its "Click to see test details" link is clicked, which the panel's button performs for you.
- **Submissions.** The extension never submits code and has no code path that could. Every submit is yours.
- **Downloads.** The `.in` / `.out` files are built in your browser from the text already on the page and saved through a blob URL. They are not uploaded anywhere.
- **The minimizer case file.** The **Send to the minimizer** button saves `cfmin-case.json` the same way: built in your browser from the page, saved through a blob URL, not uploaded. That file does contain your submitted code and the test, so it holds whatever you submitted; keep it wherever you keep your own solutions.
- **Third parties.** None. No analytics, no telemetry, no ads, no trackers.

Questions or a bug: open an issue at https://github.com/KarimAlkabily/cf-debug-kit/issues.
