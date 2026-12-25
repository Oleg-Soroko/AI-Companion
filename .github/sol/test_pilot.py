"""Offline checks for the fork workflow. No key, network, or generated code is used."""

import json
import os
from pathlib import Path
import contextlib
import io
import tempfile
import unittest
from unittest.mock import patch

import pilot
import verify


def run(number, outcome="success"):
    return {"id": 100 + number, "run_number": number, "status": "completed",
            "actor": {"login": "Oleg-Soroko"}, "conclusion": outcome, "run_attempt": 1}


class PilotTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.base = Path(folder.name)
        env = patch.dict(os.environ, {"GITHUB_OUTPUT": str(self.base / "out"),
                                      "GITHUB_STEP_SUMMARY": str(self.base / "summary"),
                                      "GITHUB_SHA": "local", "GITHUB_EVENT_NAME": "schedule",
                                      "GITHUB_RUN_NUMBER": "7"}, clear=True)
        env.start()
        self.addCleanup(env.stop)
        self.enterContext(contextlib.redirect_stdout(io.StringIO()))

    def test_no_manual_start(self):
        with patch.object(pilot, "github", return_value={"workflow_runs": [], "total_count": 0}):
            pilot.gate()
        self.assertFalse((self.base / "out").exists())

    def test_first_manual_and_last_slot(self):
        os.environ["GITHUB_EVENT_NAME"] = "workflow_dispatch"
        with patch.object(pilot, "github", return_value={"workflow_runs": [run(7)], "total_count": 1}):
            pilot.gate()
            self.assertIn("slot=1\n", (self.base / "out").read_text())
            os.environ["GITHUB_RUN_NUMBER"] = "57"
            pilot.gate()
            self.assertIn("stop=true", (self.base / "out").read_text())
        self.assertLessEqual(pilot.SLOTS * pilot.RESERVE, pilot.BUDGET)

    def test_history_counts_only_verified_candidates(self):
        runs = [run(1), run(2, "failure"), run(3), run(4)]
        receipts = {101: (1000, "candidate"), 102: (2000, "candidate"), 103: (900, "clear")}
        self.assertEqual(pilot.history(1, 5, runs, receipts), (3900 + pilot.RESERVE, 1, 3))
        with self.assertRaises(SystemExit):
            pilot.history(1, 2, [dict(run(1), status="queued")], receipts)

    def test_stop_after_five_misses(self):
        replies = [{"workflow_runs": [run(2)], "total_count": 1},
                   {"workflow_runs": [run(i) for i in range(2, 7)]},
                   {"artifacts": [{"name": "sol-v1-8500-clear", "workflow_run": {"id": 100+i}}
                                  for i in range(2, 7)]}]
        with patch.object(pilot, "github", side_effect=replies):
            pilot.gate()
        self.assertEqual((self.base / "out").read_text(), "stop=true\n")

    def test_schedule_requires_an_actual_owner_receipt(self):
        for receipt_id, expected in [(99, False), (106, True)]:
            replies = [{"workflow_runs": [run(6)], "total_count": 1},
                       {"workflow_runs": [run(6)]},
                       {"artifacts": [{"name": "sol-v1-5000-clear", "workflow_run": {"id": receipt_id}}]}]
            with patch.object(pilot, "github", side_effect=replies):
                pilot.gate()
            self.assertEqual((self.base / "out").exists(), expected)

    def test_unique_targets_and_existing_suites(self):
        targets = pilot.targets()[:pilot.SLOTS]
        self.assertEqual(len({p for p, _, _ in targets}), pilot.SLOTS)
        for prod, suite, _ in targets:
            self.assertTrue(prod.is_file() and suite.is_file())
            self.assertRegex(suite.stem, "^Companion[A-Za-z0-9]+Tests$")

    def test_missing_key_and_oversize_request(self):
        with patch.object(pilot, "api") as api:
            with self.assertRaises(SystemExit):
                pilot.propose(1)
            api.assert_not_called()
            os.environ["AI_FIX_OPENAI_API_KEY"] = "offline"
            api.return_value = {"input_tokens": pilot.MAX_INPUT + 1}
            with patch.object(pilot, "targets", return_value=[(Path(__file__), Path(__file__), 1)]):
                with self.assertRaises(SystemExit):
                    pilot.propose(1)
            api.assert_called_once()
            self.assertEqual(api.call_args.args[0], "/input_tokens")

    def test_generated_patch_is_scoped(self):
        prod = self.base / "CompanionExample.java"
        suite = self.base / "CompanionExampleTests.java"
        prod.write_text("class CompanionExample {\n    static int n = 0;\n}\n")
        suite.write_text("class CompanionExampleTests {\n}\n")
        data = {"result": "candidate", "reason": "Offline probe.", "before": "    static int n = 0;",
                "after": "    static int n = 1;",
                "test_body": 'h.assertTrue(CompanionExample.n == 1, "expected one");\nh.succeed();'}
        os.environ["AI_FIX_OPENAI_API_KEY"] = "offline"
        response = {"status": "completed", "usage": {"input_tokens": 200, "output_tokens": 100},
                    "output": [{"type": "message", "content": [
                        {"type": "output_text", "text": json.dumps(data)}]}]}
        folder = self.base / "proposal"
        with patch.object(pilot, "OUT", folder), patch.object(pilot, "targets", return_value=[(prod, suite, 1)]), \
                patch.object(pilot, "api", side_effect=[{"input_tokens": 200}, response]) as api:
            pilot.propose(1)
            payload = api.call_args.args[1]
            self.assertEqual(payload["model"], "gpt-6.2-sol")
            self.assertLessEqual(payload["max_output_tokens"], pilot.MAX_OUTPUT)
        self.assertIn("cost=1400", (self.base / "out").read_text())
        self.assertIn("solRegressionCompanionExample", (folder / "test.patch").read_text())
        self.assertIn("+    static int n = 1;", (folder / "fix.patch").read_text())
        for invalid in (dict(data, before="not present"), dict(data, after="System.exit(0);"),
                        dict(data, test_body="h.succeed();")):
            with self.assertRaises(ValueError):
                pilot.patches(prod, suite, "example", invalid)

    def test_game_test_verdicts(self):
        pattern = ("Game test selection: pool=1 selected=1 pool-required=1 selected-required={} repeat={}\n"
                   "GAME TESTS COMPLETE\n")
        red = pattern.format(1, 1) + "1 required tests failed\nregression failed at 0"
        green = pattern.format(16, 16) + "All 16 required tests passed"
        verify.check_log(red, 1, "regression", "before")
        verify.check_log(green, 0, "regression", "after")
        for log, rc, mode in [(red, 0, "before"), (green, 1, "after"), (green, 0, "before"),
                              ("BUILD FAILED", 1, "before"), (red, 0, "after")]:
            with self.assertRaises(SystemExit):
                verify.check_log(log, rc, "regression", mode)


if __name__ == "__main__":
    unittest.main(verbosity=2)
