# cfmin: shrink a failing test

`cfmin.py` takes a test your solution fails on and cuts it down to the smallest input that still fails. A 10000-line input becomes two lines you can read, print and step through by hand. It runs on your own machine, needs no internet and submits nothing.

One file, Python 3 standard library only. Nothing to install with pip.

## What you need

- **Python 3.8 or newer.** On Windows install it from [python.org](https://www.python.org/downloads/) and tick **Add python.exe to PATH** during setup. Check with `python --version`.
- **A C++ compiler**, only if the solution you are shrinking is C++. MinGW-w64 works: install it (for example `winget install BrechtSanders.WinLibs.POSIX.UCRT`), then check `g++ --version` in a new terminal.
- **A JDK**, only for Java solutions (`javac --version`). Python solutions need nothing extra.

The tool compiles your solution once and reuses the binary, so a run of a few hundred attempts takes seconds.

## Step 1: get the case out of the extension

On the failing submission page, the panel has a **Send to the minimizer** button. It downloads `cfmin-case.json`, which carries your submitted code, the test input, the jury answer, the verdict, the language, and whether Codeforces cut the input short.

Put that file next to your code, or anywhere, and remember the path.

If the panel says the input is cut off, read step 3 first.

## Step 2: run it

You need a **correct solution for the same problem** (your accepted one, or any working one). That is what tells the tool whether a smaller input still fails: it runs your buggy code and the correct code on the same input and compares their answers the way Codeforces' checker does, token by token.

```
cd cf-debug-kit\minimizer
python cfmin.py cfmin-case.json --ref correct.cpp
```

It prints what it is doing, then:

```
done in 2.0s, 5 runs, 4 of them kept
  4 lines -> 2 lines, 17 chars -> 6 chars
  still fails under the oracle: yes

  cfmin-out/min.in        the small input
  cfmin-out/min.yours     your program's output on it
  cfmin-out/min.expected  the reference's answer for this smaller input
```

Now you have a two-line input where your program prints `YES` and the right answer is `NO`. Print the values, step through the loop, and the bug is usually obvious.

## Step 3: if the input was cut short

Codeforces sends the browser only about the first 400 characters of a test. Shrinking a partial input would give you a wrong result, so the tool refuses:

```
cfmin: the exported input is cut short. Codeforces showed only about 400 characters.
```

To get the full input, submit a program that prints stdin, then save its output as `full.txt`. This one works for C++:

```cpp
#include <bits/stdc++.h>
using namespace std;
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    string s((istreambuf_iterator<char>(cin)), istreambuf_iterator<char>());
    const size_t START = 0, CHUNK = 400;
    if (START < s.size()) cout.write(s.data() + START, min(CHUNK, s.size() - START));
    cout.flush();
    return 0;
}
```

Codeforces cuts the output it shows at about 400 characters too, so it takes several submits: raise `START` to 400, 800, ... for the next window. Multi-test inputs make this unreliable, because Codeforces shows the output of the first test where the program fails, which may not be the one you were debugging. Then:

```
python cfmin.py cfmin-case.json --ref correct.cpp --input full.txt
```

## The three ways it decides "still fails"

- `--ref correct.cpp`: the reference solution. Compares token by token, ignoring whitespace, exactly like the extension's diff. Works for C++, Python and Java references (`--ref correct.py`, `--ref Correct.java`).
- `--checker "python my_judge.py"`: your own judge. It gets the candidate input on stdin and must exit 0 when that input still fails, non-zero when it passes. The environment variable `CFMIN_CASE` points at the output folder.
- **Crash mode**, automatic for `RUNTIME_ERROR`, `TIME_LIMIT_EXCEEDED`, `IDLENESS_LIMIT_EXCEEDED` and `MEMORY_LIMIT_EXCEEDED` cases. No reference needed: a smaller input counts if your program still crashes or still times out on it. Crash mode is never used for a wrong answer, because "still wrong" is not something a crash can tell you.

A wrong-answer case with no reference and no checker is refused. Shrinking without a judge would be guessing, and a guessed result is worse than none.

## Lines or tokens

`--mode auto` (the default) works line by line when the first line is a count and the next few lines all have the same number of items, which is the shape of most Codeforces inputs. Otherwise it works token by token. Force one with `--mode lines` or `--mode tokens`.

The first line is kept as a header by default, because it is usually the number of test cases or the size of the array, and removing it changes what the input means. Its number is rewritten to match however many items are left, so the file stays a valid input. `--no-keep-first` lets the first line go too, and `--no-fix-count` stops the rewriting.

## Flags

| Flag | What it does |
| --- | --- |
| `--ref FILE` | correct solution, `.cpp` / `.py` / `.java` |
| `--checker CMD` | your own judge, exit 0 means still fails |
| `--input FILE` | use this input instead of the one in the case, or the full input when the case is cut |
| `--code FILE` | use this source instead of the one in the case |
| `--lang cpp\|python\|java` | needed with `--code` when the extension is not the source of the language |
| `--mode auto\|lines\|tokens` | how to split the input |
| `--max-runs N` | stop after N runs (default 4000) |
| `--timeout S` | seconds one run may take (default 5) |
| `--out DIR` | where `min.in` and friends go (default `cfmin-out`) |
| `--no-keep-first` | allow the first line to be removed |
| `--no-fix-count` | never rewrite a leading count |

You can also skip the case file entirely:

```
python cfmin.py --code sol.cpp --input in.txt --lang cpp --ref correct.cpp
```

## Limits you should know

- **It does not find the bug.** It gives you a small input. Reading that input and stepping through your code is still your job.
- **The result is only as good as the reference.** If `correct.cpp` is wrong, every answer the tool gives is wrong, quietly. It does check one thing first: the original input must fail under the reference, or it stops and tells you so.
- **Random or unstable solutions.** A solution that uses `rand()`, uninitialised memory, or a pointer into freed memory can behave differently run to run, and the minimized input may stop failing. Shrinking assumes the same input gives the same answer.
- **Time and memory limits do not travel.** A time-limit failure on Codeforces may pass in a second on your machine, and a memory-limit failure needs the same limit locally. The tool measures only "crashed" and "took longer than `--timeout`".
- **Interactive problems** cannot be shrunk this way: there is no fixed input to shrink.
- **Problems with a special checker** (any problem whose answer is judged by a checker rather than by comparing text) need `--checker` with the real checker. A `--ref` diff will disagree with Codeforces on those.
- **Multiple test cases in one input**: the minimized input is still a valid input that fails, but it is one case's worth of data, not the case Codeforces reported.
- **Very large inputs** can hit `--max-runs`; the tool then says so, and the result is smaller but may not be minimal.
- **Nothing is submitted and nothing is uploaded.** The tool reads your files, runs your code locally, and writes three files. That is all.

## What was verified

Checked on 2026-12-11 on Linux with g++ 11.4, Python 3.10 and JDK 17:

- `tests/run_tests.py` runs seven checks and all seven pass: a C++ wrong answer with `--ref` shrinks from 12 numbers to `1 -10` in 5 runs (`min.yours` = `0`, `min.expected` = `-10`), the same case in Python shrinks the same way, a case saved with Windows line endings shrinks the same way, the `--checker` oracle gives the same result, a wrong answer without a judge is refused, a truncated case is refused, and a runtime-error case shrinks to `6 2 6 5 3 5 8` in 15 runs with the program still crashing on it.
- A Java solution whose public class is not `Main` compiles and shrinks correctly.
- The full path from the extension: a captured real submission page (wrong answer on test 2, input cut at 428 characters) exported through the panel's button, then refused by the tool for being cut short, with a message pointing at the stdin-printing program above. A fixture page with a complete test exported the same way and shrank from 4 lines to `1 / 6 7`, with `YES` against an expected `NO`.
- The extension's export was checked in a real Chromium browser (Microsoft Edge 159): the button renders in the panel, and the file it saves is `cfmin-case.json` with the source, test, verdict, language and truncation flags. The source it extracts from the page compiles with g++ (`#include <bits/stdc++.h>` comes back intact, not `&lt;`).

Not verified:

- Windows. The tool uses only the standard library and `subprocess`, its paths are built with `os.path.join`, and CRLF input is normalized, but every run above was on Linux. If something breaks on Windows it will be the compiler lookup (`g++` not on PATH) or a path with spaces.
- A live time-limit or memory-limit case. Crash mode was tested on a segmentation fault only.
- Problems where the reference solution and the buggy one read the input differently (for example, one reads until EOF and the other trusts a count). The count rewriting can then produce an input one of them misreads. It still counts only inputs where the answers differ, but the report may not be the failure you saw.
