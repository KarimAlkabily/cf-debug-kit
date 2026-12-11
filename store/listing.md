# Chrome Web Store listing

## Name
CF Debug Kit

## Short description (max 132 characters)
See the test your Codeforces submission failed: input, jury answer, a token diff, and .in/.out download.

## Category
Developer Tools

## Language
English

## Single purpose
Read the Codeforces pages the user is on: on a submission page, show the failing test's input, the jury answer and the user's own output with a token diff; on a submissions list, add one link to each of the user's own rows that opens that submission's full page. The purpose is to help the user debug a failure without guessing.

## Detailed description
CF Debug Kit adds a panel to a failing Codeforces submission, and a one-click way into it from your submissions list.

On a submission that did not pass, the panel shows the test that failed:

- the test input and the jury answer, each with a copy button and a download as .in / .out
- a token-level diff of your output against the jury answer, with the first difference highlighted and twelve tokens of context on each side, plus the token counts
- the checker comment Codeforces sends, when there is one
- a small "debug" link on each of your submissions in a submissions list, so the full submission page (and this panel) opens in one click instead of Codeforces' source popup
- one line, and nothing else, when Codeforces sent only part of the test: the panel cannot work on that test

Nothing is stored, nothing is sent anywhere, and the extension never submits code. Every submit stays yours.

Known limitation, stated in the extension and in the README: the panel is built for tests that arrive complete. Codeforces does not send the whole test to the browser, only roughly the first 400 characters, and it does not mark the cut. When a block looks cut, the panel says in one line that it cannot work on that test and shows nothing else.

## Screenshots
store/screenshots/screenshot-1.png, screenshot-2.png, screenshot-3.png (1280x800).
