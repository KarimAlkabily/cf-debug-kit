"""Run the minimizer against the cases in this folder.

    python tests/run_tests.py          (from the minimizer folder)

Needs g++ on PATH for the C++ cases; the Python case needs nothing else.
Each check runs cfmin.py in a temporary directory and asserts on the files it
writes. Nothing here talks to the network.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CFMIN = os.path.join(ROOT, "cfmin.py")


def case(name):
    return os.path.join(HERE, name)


def run(args, tmp):
    proc = subprocess.run([sys.executable, CFMIN] + args + ["--out", os.path.join(tmp, "out")],
                          capture_output=True, text=True, cwd=tmp, timeout=600)
    return proc


def read(tmp, name):
    path = os.path.join(tmp, "out", name)
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8") as fh:
        return fh.read()


def check(name, args, want_rc, want=None, contains=None):
    tmp = tempfile.mkdtemp(prefix="cfmin-test-")
    try:
        proc = run(args, tmp)
        out = (proc.stdout or "") + (proc.stderr or "")
        problems = []
        if want_rc is not None and proc.returncode != want_rc:
            problems.append("exit %d, wanted %d" % (proc.returncode, want_rc))
        if contains and contains not in out:
            problems.append("output does not mention %r" % contains)
        if want:
            for fname, text in want.items():
                got = read(tmp, fname)
                if got is None:
                    problems.append("%s was not written" % fname)
                elif got != text:
                    problems.append("%s is %r, wanted %r" % (fname, got, text))
        if problems:
            print("FAIL  %s\n      %s\n%s" % (name, "; ".join(problems), out[-1500:]))
            return False
        print("ok    %s" % name)
        return True
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def crash_case():
    tmp = tempfile.mkdtemp(prefix="cfmin-test-")
    try:
        proc = run([case("case_crash.json")], tmp)
        got = read(tmp, "min.in")
        if proc.returncode != 0 or not got:
            print("FAIL  crash case\n%s" % ((proc.stdout or "") + (proc.stderr or ""))[-1500:])
            return False
        parts = got.split()
        if int(parts[0]) != len(parts) - 1 or len(parts) - 1 > 6:
            print("FAIL  crash case: min.in is %r, wanted 6 numbers with a matching count" % got)
            return False
        # the program must still crash on the smaller input
        src = json.load(open(case("case_crash.json")))["source"]
        with open(os.path.join(tmp, "sol.cpp"), "w") as fh:
            fh.write(src)
        exe = os.path.join(tmp, "sol")
        subprocess.run(["g++", "-O2", "-std=c++17", "-o", exe, os.path.join(tmp, "sol.cpp")], check=True)
        rc = subprocess.run([exe], input=got.encode(), capture_output=True).returncode
        if rc == 0:
            print("FAIL  crash case: the program does not crash on %r" % got)
            return False
        print("ok    crash case (%r, exit %d)" % (got.strip(), rc))
        return True
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    if not shutil.which("g++"):
        print("g++ is not on PATH; the C++ cases cannot run.")
        return 1
    results = []
    results.append(check("C++ wrong answer, --ref oracle", [case("case_max.json"),
                                                            "--ref", case("solution_correct.cpp")],
                         0, want={"min.in": "1 -10\n", "min.yours": "0\n", "min.expected": "-10\n"}))
    results.append(check("Python wrong answer, --ref oracle", [case("case_max_py.json"),
                                                               "--ref", case("solution_correct.cpp")],
                         0, want={"min.in": "1 -10\n"}))
    # a case saved with Windows line endings must minimize the same way
    tmpdir = tempfile.mkdtemp(prefix="cfmin-test-")
    data = json.load(open(case("case_max.json")))
    data["input"] = data["input"].replace("\n", "\r\n")
    path = os.path.join(tmpdir, "crlf.json")
    json.dump(data, open(path, "w"))
    results.append(check("CRLF input is normalized", [path, "--ref", case("solution_correct.cpp")],
                         0, want={"min.in": "1 -10\n"}))
    shutil.rmtree(tmpdir, ignore_errors=True)
    results.append(check("custom --checker oracle", [case("case_max.json"), "--checker",
                                                     "%s %s" % (sys.executable, case("judge_max.py"))],
                         0, want={"min.in": "1 -10\n"}))
    results.append(check("wrong answer with no oracle is refused", [case("case_max.json")],
                         1, contains="needs a judge"))
    results.append(check("cut-off input: the complete part still fails", [case("case_cut.json"),
                                                                          "--ref", case("solution_correct.cpp")],
                         0, want={"min.in": "1 -2\n"}))
    results.append(check("cut-off input that passes is refused", [case("case_cut_passes.json"),
                                                                  "--ref", case("solution_correct.cpp")],
                         1, contains="cut short"))
    results.append(check("--no-salvage refuses a cut-off input", [case("case_cut.json"), "--ref",
                                                                  case("solution_correct.cpp"), "--no-salvage"],
                         1, contains="cut short"))
    results.append(check("stress mode finds and shrinks a failing test",
                         ["--code", case("solution_buggy.cpp"), "--lang", "cpp",
                          "--gen", "%s %s" % (sys.executable, case("gen_max.py")),
                          "--tests", "40", "--ref", case("solution_correct.cpp")],
                         0, contains="found by generator seed"))
    results.append(crash_case())

    print()
    print("%d of %d checks passed" % (sum(1 for r in results if r), len(results)))
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
