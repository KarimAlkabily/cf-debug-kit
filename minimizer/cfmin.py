#!/usr/bin/env python3
"""cfmin - shrink a failing Codeforces test to the smallest input that still fails.

It takes the case your extension exported (cfmin-case.json: your source, the
test input, the expected answer, the verdict) and runs delta debugging on the
input until no smaller version of it still fails.

Oracles: the tool can only tell that a smaller input "still fails" if something
can judge the answer. Pick one:

  --ref FILE      a correct solution for the same problem. A candidate input is
                  kept when your program's output differs from the reference's.
  --checker CMD   your own judge. It gets the candidate input on stdin and the
                  case directory in $CFMIN_CASE; exit 0 means "still fails".
  crash mode      automatic when the verdict is a runtime error or a time limit
                  and no --ref/--checker is given: a candidate is kept when your
                  program exits non-zero or times out.

A wrong answer with no reference cannot be minimized honestly: nobody can tell
whether a smaller input is still wrong. The tool says so instead of guessing.

Usage
  python cfmin.py cfmin-case.json --ref correct.cpp
  python cfmin.py cfmin-case.json --ref correct.cpp --input full.txt
  python cfmin.py --code sol.cpp --input in.txt --lang cpp --ref correct.cpp
  python cfmin.py cfmin-case.json --checker "python judge.py"

No third-party packages, no network, nothing outside the case directory.
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

VERSION = "1.1.0"
MAX_RUNS_DEFAULT = 4000
TIMEOUT_DEFAULT = 5.0
TESTS_DEFAULT = 200


def tokens(text):
    return text.split()


def log(msg):
    sys.stdout.write(msg + "\n")
    sys.stdout.flush()


class Runner:
    """Compiles once and runs the program many times."""

    def __init__(self, lang, source, workdir, timeout):
        self.lang = lang
        self.source = source
        self.workdir = workdir
        self.timeout = timeout
        self.cmd = None
        self.prepared = False

    def _which(self, name):
        path = shutil.which(name)
        if not path:
            raise SystemExit("cfmin: %s is not on PATH. Install it and reopen the terminal." % name)
        return path

    def prepare(self):
        if self.prepared:
            return
        if self.lang == "cpp":
            src = os.path.join(self.workdir, "solution.cpp")
            exe = os.path.join(self.workdir, "solution.exe" if os.name == "nt" else "solution")
            with open(src, "w", encoding="utf-8") as fh:
                fh.write(self.source)
            compiler = shutil.which("g++") or shutil.which("clang++")
            if not compiler:
                raise SystemExit("cfmin: no C++ compiler found (g++ or clang++).")
            res = subprocess.run([compiler, "-O2", "-std=c++17", "-o", exe, src],
                                 capture_output=True, text=True)
            if res.returncode != 0:
                raise SystemExit("cfmin: the C++ source did not compile:\n" + res.stderr[:2000])
            self.cmd = [exe]
        elif self.lang == "python":
            src = os.path.join(self.workdir, "solution.py")
            with open(src, "w", encoding="utf-8") as fh:
                fh.write(self.source)
            self.cmd = [sys.executable, src]
        elif self.lang == "java":
            m = re.search(r"\bpublic\s+(?:final\s+)?class\s+(\w+)", self.source)
            name = m.group(1) if m else "Main"
            src = os.path.join(self.workdir, name + ".java")
            with open(src, "w", encoding="utf-8") as fh:
                fh.write(self.source)
            javac = self._which("javac")
            res = subprocess.run([javac, "-d", self.workdir, src], capture_output=True, text=True)
            if res.returncode != 0:
                raise SystemExit("cfmin: the Java source did not compile:\n" + res.stderr[:2000])
            self.cmd = [self._which("java"), "-cp", self.workdir, name]
        else:
            raise SystemExit("cfmin: unknown language %r (expected cpp, python or java)." % self.lang)
        self.prepared = True

    def run(self, input_text):
        """Returns (returncode, stdout, timed_out). returncode None means crash."""
        self.prepare()
        try:
            res = subprocess.run(self.cmd, input=input_text.encode("utf-8"),
                                 stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                 timeout=self.timeout, cwd=self.workdir)
            return res.returncode, res.stdout.decode("utf-8", "replace"), False
        except subprocess.TimeoutExpired:
            return None, "", True
        except OSError as exc:
            raise SystemExit("cfmin: could not run the program: %s" % exc)


class Oracle:
    """Answers one question: does this candidate input still fail?"""

    def __init__(self, runner, mode, ref=None, checker=None, case_dir=None, expected=None, crash_ok=False):
        self.runner = runner
        self.mode = mode
        self.ref = ref
        self.checker = checker
        self.case_dir = case_dir
        self.expected = expected
        self.crash_ok = crash_ok
        self.runs = 0
        self.kept = 0
        self.ref_empty = False

    def fails(self, input_text):
        self.runs += 1
        if self.mode == "checker":
            env = dict(os.environ)
            env["CFMIN_CASE"] = self.case_dir or ""
            try:
                res = subprocess.run(self.checker, shell=True, input=input_text.encode("utf-8"),
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                     timeout=max(self.runner.timeout, 30), env=env)
            except subprocess.TimeoutExpired:
                return False
            verdict = res.returncode == 0
        elif self.mode == "ref":
            mine_code, mine_out, mine_slow = self.runner.run(input_text)
            ref_code, ref_out, ref_slow = self.ref.runner.run(input_text)
            if ref_slow or ref_code not in (0, None):
                return False          # the reference cannot judge this input
            if not ref_out.strip():
                # The reference read the input and printed nothing, so it bailed
                # out (usually a candidate with a number missing). Nothing to compare.
                self.ref_empty = True
                return False
            if mine_slow or mine_code not in (0, None):
                verdict = self.crash_ok   # a crash only counts if the original crashed too
            else:
                verdict = tokens(mine_out) != tokens(ref_out)
        else:                          # crash mode
            code, _out, slow = self.runner.run(input_text)
            verdict = slow or code not in (0, None)
        if verdict:
            self.kept += 1
        return verdict

def split_evenly(items, n):
    k, m = divmod(len(items), n)
    out, start = [], 0
    for i in range(n):
        end = start + k + (1 if i < m else 0)
        if end > start:
            out.append(items[start:end])
        start = end
    return out


def ddmin(items, fails, max_runs, runs_left):
    """Classic delta debugging: drop chunks while the failure survives."""
    n = 2
    while len(items) >= 2 and runs_left[0] > 0:
        subsets = split_evenly(items, min(n, len(items)))
        reduced = False
        for i in range(len(subsets)):
            if runs_left[0] <= 0:
                break
            cand = []
            for j, subset in enumerate(subsets):
                if j != i:
                    cand.extend(subset)
            if not cand:
                continue
            runs_left[0] -= 1
            if fails(cand):
                items = cand
                n = max(n - 1, 2)
                reduced = True
                break
        if not reduced:
            if n >= len(items):
                break
            n = min(n * 2, len(items))
    return items


def render(header, body, mode, fix_count):
    """Rebuild the input text from a (possibly rewritten) header and body."""
    if mode == "tokens":
        parts = list(body)
        if header is not None:
            head = header
            if fix_count and re.fullmatch(r"\d+", header.strip() or "x") and len(body) != int(header):
                head = str(len(body))
            parts = [head] + parts
        return " ".join(parts) + "\n"
    lines = list(body)
    if header is not None:
        head = header
        if fix_count and re.fullmatch(r"\d+", header.strip() or "x") and len(body) != int(header):
            head = str(len(body))
        lines = [head] + lines
    return "\n".join(lines) + ("\n" if lines else "")


def guess_mode(text):
    """Lines when the input looks like T followed by T lines of equal width."""
    lines = [l for l in text.split("\n") if l.strip()]
    if len(lines) <= 3:
        return "tokens"
    widths = {len(l.split()) for l in lines[1:]}
    if len(widths) == 1:
        width = next(iter(widths))
        if 1 <= width <= 8:
            return "lines"
    return "tokens"


def split_case(text, mode):
    """Split an input into the (header, body) pair the shrinker works on."""
    lines = text.split("\n")
    if lines and lines[-1] == "":
        lines.pop()
    header = lines[0] if len(lines) > 1 else None
    body = lines[1:] if header is not None else lines
    if mode == "tokens" and header is not None:
        parts = header.split()
        body = parts[1:] + [l for l in body if l.strip()]
        header = parts[0] if parts else None
    if mode == "tokens":
        body = " ".join(body).split()
    return header, body


def cut_partial_token(text):
    """Drop the trailing token of a cut-off input: it may be half a number."""
    if not text or text.endswith("\n"):
        return text
    i = max(text.rfind(" "), text.rfind("\n"), text.rfind("\t"))
    return text[:i] if i > 0 else ""


def salvage_input(text, mode, oracle):
    """Keep the complete part of a cut-off input, and check that it still fails.

    Returns (text, header, body, count_was_fixed) or None. The count rewrite is
    tried first, because it is what makes the usual "n, then n items" input
    valid again; the untouched prefix is the fallback, for inputs whose first
    number is a capacity rather than a count.
    """
    cut = cut_partial_token(text)
    if not cut.strip():
        return None
    header, body = split_case(cut, mode)
    candidate = render(header, body, mode, True)
    if oracle.fails(candidate):
        return candidate, header, body, True
    plain = cut.rstrip("\n") + "\n"
    if plain != candidate and oracle.fails(plain):
        return plain, header, body, False
    return None


def generate(cmd, seed, timeout):
    """Run the generator for one seed and return the test it printed."""
    env = os.environ.copy()
    env["CFMIN_SEED"] = str(seed)
    try:
        res = subprocess.run("%s %d" % (cmd, seed), shell=True, capture_output=True,
                             text=True, timeout=timeout, env=env)
    except subprocess.TimeoutExpired:
        raise SystemExit("cfmin: the generator did not finish within %gs (seed %d)." % (timeout, seed))
    if res.returncode != 0:
        raise SystemExit("cfmin: the generator failed (seed %d):\n%s" % (seed, (res.stderr or "")[:1500]))
    return res.stdout


def load_case(path):
    with open(path, "r", encoding="utf-8") as fh:
        data = json.load(fh)
    for key in ("source", "language"):
        if not data.get(key):
            raise SystemExit("cfmin: %s has no %r field. Export the case again from the extension." % (path, key))
    return data


def main(argv=None):
    ap = argparse.ArgumentParser(description="Shrink a failing Codeforces test to the smallest input that still fails.")
    ap.add_argument("case", nargs="?", help="cfmin-case.json exported by CF Debug Kit")
    ap.add_argument("--code", help="solution source file (instead of a case file)")
    ap.add_argument("--input", help="input file (instead of, or overriding, the case file)")
    ap.add_argument("--lang", choices=["cpp", "python", "java"], help="language of the solution")
    ap.add_argument("--ref", help="a correct solution for the same problem (cpp/python/java by extension)")
    ap.add_argument("--checker", help="shell command that exits 0 when a candidate input still fails")
    ap.add_argument("--gen", help="stress mode: a program that prints one random test case; the seed "
                                  "is passed as its first argument and in $CFMIN_SEED")
    ap.add_argument("--tests", type=int, default=TESTS_DEFAULT,
                    help="stress mode: how many generated tests to try (default %d)" % TESTS_DEFAULT)
    ap.add_argument("--seed-start", type=int, default=1, help="stress mode: first seed (default 1)")
    ap.add_argument("--mode", choices=["auto", "lines", "tokens"], default="auto")
    ap.add_argument("--max-runs", type=int, default=MAX_RUNS_DEFAULT,
                    help="stop after this many runs (default %d)" % MAX_RUNS_DEFAULT)
    ap.add_argument("--timeout", type=float, default=TIMEOUT_DEFAULT,
                    help="seconds one run may take (default %g)" % TIMEOUT_DEFAULT)
    ap.add_argument("--out", default="cfmin-out", help="directory for min.in / min.yours (default cfmin-out)")
    ap.add_argument("--no-keep-first", action="store_true", help="allow the first line to be removed too")
    ap.add_argument("--no-fix-count", action="store_true", help="never rewrite a leading count")
    ap.add_argument("--no-salvage", action="store_true",
                    help="refuse a cut-off input instead of keeping its complete part")
    ap.add_argument("--version", action="version", version="cfmin " + VERSION)
    args = ap.parse_args(argv)

    if args.gen and args.input:
        raise SystemExit("cfmin: --gen makes its own tests, so drop --input.")

    case = {}
    if args.case:
        case = load_case(args.case)
    source = case.get("source")
    lang = args.lang or case.get("language")
    if args.code:
        with open(args.code, "r", encoding="utf-8") as fh:
            source = fh.read()
        if not lang:
            lang = {"py": "python", "java": "java"}.get(os.path.splitext(args.code)[1].lstrip("."), "cpp")
    if not source:
        raise SystemExit("cfmin: no source. Pass a case file or --code.")
    if not lang:
        raise SystemExit("cfmin: no language. Pass --lang cpp|python|java.")

    verdict = (case.get("verdict") or "").upper()
    crash_verdict = bool(re.search(r"RUNTIME|TIME_LIMIT|IDLENESS|MEMORY", verdict))
    if args.checker:
        oracle_mode = "checker"
    elif args.ref:
        oracle_mode = "ref"
    else:
        oracle_mode = "crash"
    if oracle_mode == "crash" and verdict and not crash_verdict:
        raise SystemExit(
            "cfmin: this case is a %s, and a smaller input can only be called 'still failing'\n"
            "       if something can judge it. A wrong answer needs a judge:\n"
            "         --ref correct.cpp      a correct solution for the same problem\n"
            "         --checker \"...\"        your own judge, exit 0 = still fails\n"
            "       Without one, shrinking would be guessing." % (verdict or "failure"))

    work = tempfile.mkdtemp(prefix="cfmin-")
    mine_dir = os.path.join(work, "mine")
    os.makedirs(mine_dir)
    runner = Runner(lang, source, mine_dir, args.timeout)

    ref_runner = None
    if args.ref:
        ext = os.path.splitext(args.ref)[1].lstrip(".").lower()
        ref_lang = {"py": "python", "java": "java"}.get(ext, "cpp")
        with open(args.ref, "r", encoding="utf-8") as fh:
            ref_source = fh.read()
        ref_dir = os.path.join(work, "ref")
        os.makedirs(ref_dir)
        ref_runner = Runner(ref_lang, ref_source, ref_dir, args.timeout)

    out_dir = args.out
    os.makedirs(out_dir, exist_ok=True)

    oracle = Oracle(runner, oracle_mode, ref=type("R", (), {"runner": ref_runner})() if ref_runner else None,
                    checker=args.checker, case_dir=os.path.abspath(out_dir),
                    expected=case.get("answer"),
                    crash_ok=crash_verdict)

    log("cfmin %s - %s, %s oracle" % (VERSION, lang, oracle_mode))
    if args.case:
        log("  case: %s" % args.case)
    if verdict:
        log("  verdict: %s" % verdict)
    elif oracle_mode == "crash":
        log("  no verdict: an input counts only if your code crashes or times out")

    found_seed = None
    input_text = ""
    if args.gen:
        log("  generator: %s" % args.gen)
        log("  %d tests, seeds %d to %d" % (args.tests, args.seed_start, args.seed_start + args.tests - 1))
        t0 = time.time()
        tried = 0
        for i in range(args.tests):
            seed = args.seed_start + i
            test = generate(args.gen, seed, args.timeout)
            if not test.strip():
                continue
            tried += 1
            if oracle.fails(test):
                found_seed = seed
                input_text = test
                break
        if found_seed is None:
            log("")
            log("No difference in %d generated tests (%.1fs)." % (tried, time.time() - t0))
            if oracle.ref_empty:
                log("(on some of them the reference printed nothing, so it could not judge them)")
            log("The generator may never produce the shape that breaks your code. Make it smaller and more varied.")
            shutil.rmtree(work, ignore_errors=True)
            return 3
        with open(os.path.join(out_dir, "found.in"), "w", encoding="utf-8", newline="") as fh:
            fh.write(input_text)
        log("  seed %d: your code differs on a %d-character test, kept as found.in"
            % (found_seed, len(input_text)))
    else:
        input_text = case.get("input") or ""
        if args.input:
            with open(args.input, "r", encoding="utf-8") as fh:
                input_text = fh.read()
        if not input_text:
            raise SystemExit("cfmin: no input. Pass --input or use a case file that carries one.")
        # Windows editors save CRLF; the input is rebuilt with \n, so normalize once.
        input_text = input_text.replace("\r\n", "\n").replace("\r", "\n")

    mode = guess_mode(input_text) if args.mode == "auto" else args.mode

    salvaged = False
    salvage_fixed = True
    salvage_header = None
    salvage_body = None
    if not args.gen and case.get("input_truncated") and not args.input:
        if args.no_salvage:
            raise SystemExit(
                "cfmin: the exported input is cut short. Codeforces showed only about 400 characters.\n"
                "       Get the full input first: submit a program that prints stdin (the C++ one is in\n"
                "       minimizer/README.md), save its output as a file, then run:\n"
                "         python cfmin.py CASE --input full.txt")
        got = salvage_input(input_text, mode, oracle)
        if got is None:
            raise SystemExit(
                "cfmin: the exported input is cut short, and the complete part of it does not fail\n"
                "       under this oracle, so there is nothing to shrink here.\n"
                "       Get the full input first: submit a program that prints stdin (the C++ one is in\n"
                "       minimizer/README.md), save its output as a file, then run:\n"
                "         python cfmin.py CASE --input full.txt")
        input_text, salvage_header, salvage_body, salvage_fixed = got
        salvaged = True
        if salvage_fixed:
            log("  the exported input is cut off: kept the complete part, set the count to match,")
        else:
            log("  the exported input is cut off: kept the complete part as it was,")
        log("  and your code still fails on it. What follows comes from that part, not the whole test.")

    t0 = time.time()
    if not oracle.fails(input_text):
        log("\nThe original input does NOT fail under this oracle, so there is nothing to shrink.")
        if oracle.ref_empty:
            log("  (the reference printed nothing on it, so it cannot judge this input)")
        log("If the program fails on Codeforces but not here, check the reference or the checker.")
        shutil.rmtree(work, ignore_errors=True)
        return 2

    if salvaged:
        header, body = salvage_header, salvage_body
    else:
        header, body = split_case(input_text, mode)
    if args.no_keep_first and header is not None:
        body = [header] + body
        header = None

    orig_count = len(body) + (1 if header is not None else 0)
    log("  original: %d %s, %d chars" % (orig_count,
                                        "items" if mode == "tokens" else "lines", len(input_text)))

    runs_left = [max(0, args.max_runs - oracle.runs)]
    fix_count = (not args.no_fix_count) and salvage_fixed

    def candidate(subset):
        return render(header, subset, mode, fix_count)

    def still_fails(subset):
        return oracle.fails(candidate(subset))

    body = ddmin(body, still_fails, args.max_runs, runs_left)
    final_text = candidate(body)
    still = oracle.fails(final_text)
    if not still and fix_count:
        plain = render(header, body, mode, False)
        if plain != final_text and oracle.fails(plain):
            final_text = plain
            still = True
    elapsed = time.time() - t0

    with open(os.path.join(out_dir, "min.in"), "w", encoding="utf-8", newline="") as fh:
        fh.write(final_text)
    code, mine_out, slow = runner.run(final_text)
    with open(os.path.join(out_dir, "min.yours"), "w", encoding="utf-8", newline="") as fh:
        fh.write(mine_out)
    expected_written = False
    if ref_runner is not None:
        _code, ref_out, _slow = ref_runner.run(final_text)
        with open(os.path.join(out_dir, "min.expected"), "w", encoding="utf-8", newline="") as fh:
            fh.write(ref_out)
        expected_written = True

    log("")
    log("done in %.1fs, %d runs, %d of them kept" % (elapsed, oracle.runs, oracle.kept))
    unit = "items" if mode == "tokens" else "lines"
    log("  %d %s -> %d %s, %d chars -> %d chars" % (
        orig_count, unit,
        len(body) + (1 if header is not None else 0), unit,
        len(input_text), len(final_text)))
    log("  still fails under the oracle: %s" % ("yes" if still else "NO - see the note below"))
    if found_seed is not None:
        log("  found by generator seed %d (rerun it with: %s %d)" % (found_seed, args.gen, found_seed))
    if runs_left[0] <= 0:
        log("  stopped at the --max-runs limit; the result is smaller but may not be minimal")
    if not still:
        log("  the final candidate no longer fails, which should not happen; report it as a bug")
    log("")
    log("  " + os.path.join(out_dir, "min.in") + "      the small input")
    log("  " + os.path.join(out_dir, "min.yours") + "   your program's output on it")
    if expected_written:
        log("  " + os.path.join(out_dir, "min.expected") + "  the reference's answer for this smaller input")
    elif case.get("answer"):
        log("  (no --ref, so no expected answer is written: the case's answer belongs to the original input)")
    log("")
    log(final_text if len(final_text) <= 2000 else final_text[:2000] + "\n... (see min.in)")
    shutil.rmtree(work, ignore_errors=True)
    return 0 if still else 1


if __name__ == "__main__":
    sys.exit(main())
