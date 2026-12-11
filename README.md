# CF Debug Kit

A Chrome extension for Codeforces. On a failing submission it shows the test that failed, a token-level diff of your output against the jury answer, and lets you download the test as `.in` / `.out`.

It does not store anything, does not talk to any server of its own, and never submits code. Every submit stays yours.

![The panel on a failing submission](screenshot.png)

## What it does

On a submission page with a failing verdict (wrong answer, runtime error, time limit, presentation error, and so on) a panel appears above Codeforces' own test details:

- **Load the failing test** clicks Codeforces' own "Click to see test details" link for you and reads the result. Same data you would get by clicking it yourself.
- **Token diff** of your output against the jury answer, the way Codeforces' checkers compare (token by token, whitespace ignored), with the first difference highlighted and 12 tokens of context on each side. It also tells you how many tokens each side has.
- **Input / Jury answer / Your output** in scrollable blocks, each with a copy button and a `.in` / `.out` download.
- **Truncation warning.** Codeforces cuts the shown test data at roughly 400 characters. When the text looks cut, the block is badged "possibly cut off" with the reason, and the download is named `.PARTIAL` so a partial file cannot be mistaken for the full test.
- **Echo snippet** for C++17, Python 3 and Java: a small program that prints a 400-character window of stdin, with a "start at character" field so you can page through a long input. Copy it and submit it yourself.

## Shrinking the failing test: `cfmin`

Knowing which test fails is half of it. A 10000-line input is the other half, and you cannot print it, step through it or reason about it.

`minimizer/cfmin.py` shrinks the failing test to the smallest input that still fails. It runs on your machine, needs Python 3 and a compiler, and never submits anything. The panel's **Send to the minimizer** button downloads `cfmin-case.json` with your code, the test and the jury answer, so there is no copy and paste:

```
cd minimizer
python cfmin.py cfmin-case.json --ref correct.cpp
```

It needs a correct solution for the same problem (`--ref`) so it can tell whether a smaller input still fails, and it prints the shrink as it goes. On the fixture case it turns `3 / 12 2 / 6 7 / 99 79` into `1 / 6 7`: one query, where the buggy program prints `YES` and the right answer is `NO`.

Full instructions, the other two ways to judge a candidate (your own checker command, and crash mode for runtime and time-limit failures), and the honest limits are in [minimizer/README.md](minimizer/README.md).

## Install

1. Download this repository (Code → Download ZIP, then unzip it).
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick the unzipped folder (the one with `manifest.json` in it).

Works in any Chromium browser (Chrome, Edge, Brave, Arc). Not tested on Firefox.

## Use

Open one of your submissions that failed, for example `https://codeforces.com/contest/2241/submission/401560332`. The panel appears under the submission table. Click **Load the failing test**.

## The limitation you should know about

Codeforces does not send the full test to the browser. It sends roughly the first 400 characters of the input, the participant's output and the jury answer, and it does **not** mark the cut: the string just stops mid-line.

Measured on a real submission on 2026-12-10 (`/problemset/submission/2241/401560332`, wrong answer on test 2): the input declared `10000` queries and the page sent 428 characters ending mid-line at `1 8`; the participant's output stopped at 390 characters; a complete test on the same page ended with a newline and was 17 characters long.

So the panel shows what Codeforces shows, and says when that looks incomplete. The detection uses three observable signals:

- the text stops mid-line, with no trailing newline (complete blocks end with one);
- the length sits at the ~400-character cutoff;
- the input's first line declares a count that is far larger than the number of items shown.

Two things follow from this, and both are why the extension does not pretend to do more:

- For a long test you are still looking at a window of it, not the whole thing.
- The only way to get the rest is to submit your own program that prints stdin. The echo snippet does that, 400 characters per submit, because Codeforces truncates program output the same way. Multi-test inputs make this unreliable: Codeforces shows the output of the first test where the program fails, which may not be the test you were debugging. The panel says so.

If the verdict is a compilation error or a verdict Codeforces sends no data for, the panel says there is nothing to compare.

## Privacy

Full statement: [PRIVACY.md](PRIVACY.md).

- No analytics, no telemetry, no external requests. The extension only reads the Codeforces page you are already on.
- No `chrome.storage`, no cookies, no accounts. Nothing is kept between page loads.
- No submissions. The extension never posts to `/submit` and has no code that could.

The only request the extension causes is the same one Codeforces makes when you click "Click to see test details" yourself, because that is the click it performs.

## What is verified, and what is not

Verified two ways, both on 2026-12-10:

1. **A local fixture** (`fixture.html`) whose markup was copied from a real submission page: the `span.verdict-rejected` verdict block, the `div.tests-placeholder` prototype, `a.click-to-view-tests`, and the boxes Codeforces' own `addTestBox()` builds (`pre.input`, `pre.output`, `pre.answer`, `pre.checkerComment`). The screenshot above is that fixture.
2. **A captured real page replayed offline.** The real page `https://codeforces.com/contest/2241/submission/401560332` was captured after clicking "Click to see test details", then loaded with the extension's script attached. The panel picked test 2 (the failing one), read the `WRONG_ANSWER` verdict, 31 ms, 8 KB and the checker comment, produced the diff (first difference at token 1, 126 tokens vs 128), and flagged all three blocks as cut, with the real reason on the real data: the input declares 10000 items and only 86 are shown.

A second real page was replayed the same way: `https://codeforces.com/problemset/submission/559/401560315`, a runtime error on test 3. The panel picked test 3, read `RUNTIME_ERROR`, 281 ms, 259052 KB and the checker comment ("Exit code is -1073741571"), and reported that the participant output had 0 tokens against a 1-token answer instead of pretending to diff nothing.

The **Send to the minimizer** button was checked in Microsoft Edge 159 on the same replayed page: it renders in the panel, and the file it saves (`cfmin-case.json`) carries the source, the test, the verdict, the language and the truncation flags, with the source byte for byte as submitted (`#include <bits/stdc++.h>` comes back intact and compiles) and the input marked as cut, which is what the local tool needs to refuse it.

All three echo snippets were compiled and run against a test input (g++, python3, javac 17) and their output was byte-identical to the input. Paging was checked too: with "start at character" set to 400, all three print exactly the next 400 characters, so a long input can be walked through in chunks.

Not verified, and it matters:

- gym and group-contest pages. The content script matches any `/submission/<id>` path and also runs on any page that carries both a verdict and a test-details block, but I could not open a live gym submission to prove it: Codeforces redirected the two gym submissions I tried to the gym's status page (they were not mine), and group contests need group membership;
- loading test details on a page whose link takes longer than the 12-second timeout (one contest page needed about 6 seconds);
- whether the panel placement is right on every verdict page;
- the truncation signals on a page cut in a way other than the one measured;
- verdicts that carry no test data (compilation error) — the panel has a message for it, but it was not seen on a live page;
- very large numbers of tests (the panel takes the last failing box).

If Codeforces changes its markup, the panel either does not appear or says it could not load the test. It does not guess.

## Store packages

`dist/cf-debug-kit-1.1.0.zip` is the upload package (manifest, content script, styles and icons only; the fixture is a development file and is not included, and the minimizer is a separate local tool that is not part of the extension package). `dist/cf-debug-kit-1.1.0-edge.zip` is the same package byte for byte, named for the Edge submission.

- Chrome Web Store: `store/listing.md` (listing copy), `store/permissions.md` (permission justifications), `store/screenshots/` (three 1280x800 screenshots).
- Microsoft Edge Add-ons: `store/edge/listing.md` (Partner Center fields and search terms), `store/edge/privacy-answers.md` (privacy and permission answers), `store/edge/certification-notes.md` (notes for the reviewer), `store/edge/steps.md` (publishing steps), `store/edge/assets/` (300x300 store logo and 440x280 promotional tile).

Edge uses the same Manifest V3 package with no changes. Verified on Microsoft Edge 159: the extension loads, its content script injects, and the panel renders with the token diff. The package also packs without error under Edge's own packer.

## Development

`fixture.html` renders the panel offline with synthetic test data, including a submitted-source block so the export button can be exercised: open it in a browser, or with `?auto=1` to load the test details automatically. It loads `content.js` and `style.css` directly, so there is no build step.

The minimizer has its own checks: `python minimizer/tests/run_tests.py` (needs g++) runs seven cases and prints one line each.

Files: `manifest.json`, `content.js` (all the logic), `style.css`, `fixture.html`, three icons. The minimizer lives in `minimizer/`: `cfmin.py`, `README.md`, and `tests/` with the cases and the checks.

## License

MIT.
