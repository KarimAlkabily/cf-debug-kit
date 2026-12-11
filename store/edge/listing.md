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
Read the Codeforces submission page the user is on and display the failing test's input, the jury answer and the user's own output with a token diff, so the user can debug the failure without guessing.

## Detailed description
CF Debug Kit adds a panel to a failing Codeforces submission.

On a submission that did not pass, the panel shows the test that failed:

- the test input and the jury answer, each with a copy button and a download as .in / .out
- a token-level diff of your output against the jury answer, with the first difference highlighted and twelve tokens of context on each side, plus the token counts on both sides
- the checker comment Codeforces sends, when there is one
- a clear warning when Codeforces has cut the shown test short, with downloads named .PARTIAL so a partial file cannot be mistaken for the full test
- an echo snippet for C++17, Python 3 and Java that prints a 400-character window of stdin, with a "start at character" field so you can page through a long input yourself
- a button that downloads the failing test, your submitted code and the jury answer as one file for the companion local tool that shrinks the test to its smallest failing input

Nothing is stored, nothing is sent anywhere, and the extension never submits code. Every submit stays yours.

Known limitation, stated in the extension and in the README: Codeforces does not send the whole test to the browser. It sends roughly the first 400 characters of the input, the participant's output and the jury answer, and it does not mark the cut. The panel shows what Codeforces shows and says when that looks incomplete.

## Assets
- Store logo 300x300: store/edge/assets/store-logo-300x300.png
- Small promotional tile 440x280: store/edge/assets/promo-440x280.png
- Screenshots 1280x800: store/screenshots/screenshot-1.png, screenshot-2.png, screenshot-3.png
