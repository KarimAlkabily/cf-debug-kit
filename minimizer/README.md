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

## Stress mode: let it find the failing test

When the test is too big to see, or the exported one is cut, you can skip it: give the tool a generator and it finds a failing test itself.

A generator is a program that prints one test case. cfmin runs it with the seed as its first argument (and in `$CFMIN_SEED`), reads the test from stdout, runs your code and the reference on it, and the moment the two answers differ it shrinks that test like any other.

```
python cfmin.py --code sol.cpp --lang cpp --gen "python gen.py" --ref correct.cpp
```

`gen.py` for the maximum-of-a-list problem, small values on purpose:

```python
import random, sys
seed = int(sys.argv[1]) if len(sys.argv) > 1 else 1
rnd = random.Random(seed)
n = rnd.randint(1, 4)
print(n)
print(" ".join(str(rnd.randint(-3, 0)) for _ in range(n)))
```

It prints:

```
cfmin 1.1.0 - cpp, ref oracle
  generator: python gen.py
  200 tests, seeds 1 to 200
  seed 1: your code differs on a 8-character test, kept as found.in
  original: 3 items, 8 chars
done in 0.0s, 4 runs, 4 of them kept
  3 items -> 2 items, 8 chars -> 5 chars
  still fails under the oracle: yes
  found by generator seed 1 (rerun it with: python gen.py 1)
```

- `--tests N` how many generated tests to try (default 200), `--seed-start N` the first seed (default 1). Seeds are fixed, so a run can be repeated exactly.
- The failing test as generated is kept as `cfmin-out/found.in`; the shrunken one is `min.in` as usual.
- If nothing differs in N tests it says so and exits with code 3. That means the generator never produced the shape that breaks your code, not that the code is correct.

Small values and small sizes matter: a generator that prints `n` up to 4 and values in `-3..0` finds a wrong answer in a handful of seeds, while one that prints `n` up to 100000 mostly tests your I/O speed.

## If the input was cut short

Codeforces sends the browser only about the first 400 characters of a test, so an exported input can stop mid-number. The tool then keeps the part that arrived:

1. it drops the last token, which may be half a number;
2. it rewrites the leading count to the number of items that survived, so the input is still well formed;
3. it checks with the reference that your code still fails on that part, and only then shrinks it.

```
  the exported input is cut off: kept the complete part, set the count to match,
  and your code still fails on it. What follows comes from that part, not the whole test.
```

The result is a small input that fails, but it is a small input made from the visible part of the test, not from the whole test. If your bug lives past the cut, this will not find it.

When the complete part passes, there is nothing honest to shrink, and the tool says so:

```
cfmin: the exported input is cut short, and the complete part of it does not fail
       under this oracle, so there is nothing to shrink here.
```

`--no-salvage` turns this off and refuses a cut-off input outright. If you do need the whole test, stress mode above is the way that works: submit a program that prints stdin (see "Printing stdin yourself" below), save its output as `full.txt`, and pass `--input full.txt`.

## Printing stdin yourself, if you want the whole test

This program prints stdin and nothing else. Submit it to the same problem, copy the output, and you have the beginning of the real test:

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
| `--gen CMD` | stress mode: a program that prints one test, seed in argv[1] and `$CFMIN_SEED` |
| `--tests N` | stress mode: how many generated tests to try (default 200) |
| `--seed-start N` | stress mode: first seed (default 1) |
| `--no-salvage` | refuse a cut-off input instead of keeping its complete part |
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
- **Stress mode is only as good as the generator.** It finds what the generator prints. A generator with a narrow range, or one that never prints the shape your code mishandles, will report no difference and the tool exits with code 3. That is a limit of the search, not proof your code is right.
- **A salvaged input is a prefix.** When the exported test was cut, the shrunk result comes from the visible part. If the bug only shows later in the test, this will not find it, and the tool says the result came from a part.
- **The result is only as good as the reference.** If `correct.cpp` is wrong, every answer the tool gives is wrong, quietly. It does check one thing first: the original input must fail under the reference, or it stops and tells you so. If the reference reads an input and prints nothing, the tool treats that input as unjudgeable instead of counting it as a difference, so a candidate with a number missing is not mistaken for a bug.
- **Random or unstable solutions.** A solution that uses `rand()`, uninitialised memory, or a pointer into freed memory can behave differently run to run, and the minimized input may stop failing. Shrinking assumes the same input gives the same answer.
- **Time and memory limits do not travel.** A time-limit failure on Codeforces may pass in a second on your machine, and a memory-limit failure needs the same limit locally. The tool measures only "crashed" and "took longer than `--timeout`".
- **Interactive problems** cannot be shrunk this way: there is no fixed input to shrink.
- **Problems with a special checker** (any problem whose answer is judged by a checker rather than by comparing text) need `--checker` with the real checker. A `--ref` diff will disagree with Codeforces on those.
- **Multiple test cases in one input**: the minimized input is still a valid input that fails, but it is one case's worth of data, not the case Codeforces reported.
- **Very large inputs** can hit `--max-runs`; the tool then says so, and the result is smaller but may not be minimal.
- **Nothing is submitted and nothing is uploaded.** The tool reads your files, runs your code locally, and writes three files. That is all.

## What was verified

Checked on 2026-12-11 on Linux with g++ 11.4, Python 3.10 and JDK 17:

- `tests/run_tests.py` runs ten checks and all ten pass: a C++ wrong answer with `--ref` shrinks from 12 numbers to `1 -10` in 5 runs (`min.yours` = `0`, `min.expected` = `-10`); the same case in Python shrinks the same way; a case saved with Windows line endings shrinks the same way; the `--checker` oracle gives the same result; a wrong answer without a judge is refused; a cut-off input whose complete part still fails shrinks to `1 -2`; a cut-off input whose complete part passes is refused; `--no-salvage` refuses it too; stress mode with a 1-to-4-number generator finds a failing test at seed 1 and shrinks it to `1 -1`; and a runtime-error case shrinks to `6 2 6 5 3 5 8` in 15 runs with the program still crashing on it.
- A Java solution whose public class is not `Main` compiles and shrinks correctly.
- On the real exported cut case from his own submission (428 characters, 86 of 10000 queries visible, wrong answer at the first token): the tool kept the complete part, set the count to 86, checked that the code still fails on it, and shrank it to `1 / 1 85`, where the program prints `NO` and the answer is `YES`. That run used a stand-in reference (I do not have an accepted solution for that problem), so it proves the cut-input path on real data, not the answer of that problem.
- The full path from the extension: a captured real submission page (wrong answer on test 2, input cut at 428 characters) exported through the panel's button. The tool kept the complete part, found that the visible part still fails, and shrank it; on a cut input whose visible part passes it refuses and points at the stdin-printing program. A fixture page with a complete test exported the same way and shrank from 4 lines to `1 / 6 7`, with `YES` against an expected `NO`.
- The extension's export was checked in a real Chromium browser (Microsoft Edge 159): the button renders in the panel, and the file it saves is `cfmin-case.json` with the source, test, verdict, language and truncation flags. The source it extracts from the page compiles with g++ (`#include <bits/stdc++.h>` comes back intact, not `&lt;`).

Not verified:

- Windows. The tool uses only the standard library and `subprocess`, its paths are built with `os.path.join`, and CRLF input is normalized, but every run above was on Linux. If something breaks on Windows it will be the compiler lookup (`g++` not on PATH) or a path with spaces.
- A live time-limit or memory-limit case. Crash mode was tested on a segmentation fault only.
- Problems where the reference solution and the buggy one read the input differently (for example, one reads until EOF and the other trusts a count). The count rewriting can then produce an input one of them misreads. It still counts only inputs where the answers differ, but the report may not be the failure you saw.
