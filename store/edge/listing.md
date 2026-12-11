# Microsoft Edge Add-ons — Partner Center fields

Paste these into the submission form. Character counts are noted where Partner Center enforces a limit.

## Display name
CF Debug Kit

## Short description (104 characters, limit 132)
See the test your Codeforces submission failed: input, jury answer, a token diff, and .in/.out download.

## Category
Developer tools

## Search terms (7, each under 30 characters)
1. codeforces
2. competitive programming
3. debug wrong answer
4. test cases
5. icpc training
6. codeforces extension
7. token diff

## Supported languages
English (United States)

## Single purpose statement
Read the Codeforces pages the user is on: on a submission page, show the failing test's input, the jury answer and the user's own output with a token diff; on a submissions list, add one link to each of the user's own rows that opens that submission's full page. The purpose is to help the user debug a failure without guessing.

## Detailed description
CF Debug Kit adds a panel to a failing Codeforces submission, and a one-click way into it from your submissions list.

On a submission that did not pass, the panel shows the test that failed:

- the test input and the jury answer, each with a copy button and a download as .in / .out
- a small "debug" link on each of your submissions in a submissions list, so the full submission page (and this panel) opens in one click instead of Codeforces' source popup
- one line saying where it went wrong, for example "Wrong at token 1 of 128: NO instead of YES"
- the jury answer and your output side by side, token by token, with the first difference highlighted and twelve tokens of context on each side
- the checker comment Codeforces sends, when there is one
- a block marked "cut off", with its download named .PARTIAL, when Codeforces has sent only part of a long test
- a button that downloads the failing test, your submitted code and the jury answer as one file for the companion local tool that shrinks the test to its smallest failing input

Nothing is stored, nothing is sent anywhere, and the extension never submits code. Every submit stays yours.

Known limitation, stated in the extension and in the README: the panel is built for small tests. Codeforces does not send the whole test to the browser, only roughly the first 400 characters, and it does not mark the cut. When the text looks cut the block says so and its download is named .PARTIAL.

## Assets
- Store logo 300x300: store/edge/assets/store-logo-300x300.png
- Small promotional tile 440x280: store/edge/assets/promo-440x280.png
- Screenshots 1280x800: store/screenshots/screenshot-1.png, screenshot-2.png, screenshot-3.png
