"""Verify a proposed regression on a separate runner with no API key or write access."""

from pathlib import Path
import os
import re
import subprocess
import sys


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def check_log(log, rc, method, mode):
    selection = re.search(r"Game test selection: pool=\d+ selected=(\d+) pool-required=\d+ "
                          r"selected-required=(\d+) repeat=(\d+)", log)
    require(selection and "GAME TESTS COMPLETE" in log, f"{mode}: no complete test run")
    selected, required, repeats = map(int, selection.groups())
    if mode == "before":
        require(rc != 0 and (selected, required, repeats) == (1, 1, 1)
                and "1 required tests failed" in log and f"{method.lower()} failed at " in log,
                "Regression not reproduced on the original code")
        print("Original behavior reproduced by the new regression test.")
    else:
        require(rc == 0 and required > 0 and f"All {required} required tests passed" in log,
                f"{mode}: required tests did not pass")
        if mode == "after":
            require((selected, required, repeats) == (1, 16, 16), "Expected 16 separate batches")
        print(f"{mode}: All {required} required tests passed")


def gradle(mode, *args):
    # Model-generated test output is data. Never send it to the Actions command parser.
    log = Path(f"sol-{mode}.log")
    with log.open("wb") as stream:
        proc = subprocess.run(["gradlew.bat" if os.name == "nt" else "./gradlew", *args, "--console=plain"],
                              stdout=stream, stderr=subprocess.STDOUT, timeout=900)
    return log.read_text(encoding="utf-8", errors="replace"), proc.returncode


def verify(method, suite):
    require(re.fullmatch(r"solRegressionCompanion[A-Za-z0-9]+", method), "Unexpected test method")
    require(re.fullmatch(r"Companion[A-Za-z0-9]+Tests", suite), "Unexpected test suite")
    subprocess.run(["git", "apply", "--check", "proposal/review.patch"], check=True)
    subprocess.run(["git", "apply", "proposal/test.patch"], check=True)
    log, rc = gradle("before", "runGameTestServer", "-PgameTestMethods=" + method,
                     "-PgameTestDirectory=build/pilot-before")
    check_log(log, rc, method, "before")
    subprocess.run(["git", "apply", "proposal/fix.patch"], check=True)
    subprocess.run(["git", "diff", "--check"], check=True)
    _, rc = gradle("build", "build")
    require(rc == 0, "Gradle build failed")
    for mode, args in (("after", ["-PgameTestMethods=" + method, "-PgameTestRepeat=16"]),
                       ("suite", ["-PgameTestClasses=" + suite])):
        log, rc = gradle(mode, "runGameTestServer", *args, "-PgameTestDirectory=build/pilot-" + mode)
        check_log(log, rc, method, mode)


if __name__ == "__main__":
    verify(*sys.argv[1:])
