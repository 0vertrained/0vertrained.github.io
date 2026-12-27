#!/usr/bin/env python3
"""Packs three benchmark runs of Ensemble into assets/data/ensemble-ways.json, for the display on its case study.

    python3 tools/ensemble/ways.py <a clone of 0vertrained/Ensemble, with its live-runs branch fetched>

The same 11 jobs were done three ways: by the whole team, by one agent alone, and by one agent first with a reviewer
after it. Each job left an append-only log, and what is packed here is read out of those logs: every call to a model,
who made it, when, for how long and with how many tokens, and every time the harness ran the project's tests. The
jobs of a way are laid end to end. The totals are checked against the ones the benchmark reported itself.
"""

import json
import subprocess
import sys
from datetime import datetime
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "assets/data/ensemble-ways.json"
BRANCH = "origin/live-runs"
PRICE_IN, PRICE_OUT = 0.10e-6, 0.50e-6  # Claude Haiku 5.5, list price a token in December 2026

# In the order the benchmark did them, with a few words for each.
JOBS = {
    "click-command-suggestions": "suggest a command when a name is misspelled",
    "click-default-map-nargs": "split a default into several values",
    "click-func-type-message": "keep a type’s own error message",
    "click-prompt-ansi": "drop color codes when color is off",
    "cobra-completion-os-args": "stop completion writing into os.Args",
    "cobra-no-duplicate-args": "refuse repeated arguments",
    "commander-help-group-conflict": "keep the help option in its group",
    "commander-inspect-ipv6": "move the inspector port on for IPv6",
    "commander-unicode-variadic": "read placeholders in other scripts",
    "ron-char-apostrophe": "refuse an unescaped apostrophe",
    "ron-implicit-some": "keep a Some that has no parentheses",
}

TEAM = ["product-owner", "architect", "tech-lead", "developer-1", "developer-2", "reviewer", "qa", "security", "release"]
WAYS = [
    # id, the benchmark's folder, what its job folders end in, the lanes, and the calls and tokens it reported
    ("team", "20261225-035357-benchmark6", "", TEAM, 186, 3198583),
    ("alone", "20261225-035357-benchmark6", "-alone", ["engineer"], 46, 581107),
    ("now", "20261226-214638-benchmark8", "", ["developer-1", "reviewer", "team"], 89, 1280765),
]


def main(repo):
    def git(*words):
        return subprocess.run(["git", "-C", repo, *words], capture_output=True, text=True, check=True).stdout

    def moment(event):
        return datetime.fromisoformat(event["at"].replace("Z", "+00:00")).timestamp()

    kinds, ways = [], []
    for way, folder, ending, lanes, calls, tokens in WAYS:
        offset, jobs, log, tests = 0.0, [], [], []
        for job in JOBS:
            path = f"runs/{folder}/{job}{ending}/"
            (name,) = [f for f in git("ls-tree", "--name-only", BRANCH, path).split() if f.endswith("events.jsonl")]
            events = [json.loads(line) for line in git("show", f"{BRANCH}:{name}").splitlines()]
            began = moment(events[0])
            assert events[-1]["type"] == "run.finished" and events[-1]["status"] == "succeeded", name
            at = lambda event: offset + moment(event) - began
            # Two changes can be under review at once, so a call is told apart by what it is about.
            about_what = lambda event: (event["agent"], event["kind"], event.get("subject"))
            waiting, given_away = {}, False
            for event in events:
                if event["type"] == "handed.over":
                    given_away = True
                elif event["type"] == "agent.called":
                    waiting[about_what(event)] = event
                elif event["type"] == "model.responded":
                    asked = waiting.pop(about_what(event))
                    if event["kind"] not in kinds:
                        kinds.append(event["kind"])
                    lane = "team" if way == "now" and given_away else event["agent"]
                    row = [lanes.index(lane), at(asked), at(event) - at(asked), event["inputTokens"], event["outputTokens"]]
                    log.append([row[0], round(row[1] * 10), max(1, round(row[2] * 10)), *row[3:], kinds.index(event["kind"])])
                elif event["type"] in ("trial.ran", "command.ran") and event.get("command"):
                    spent = event["durationMs"] / 1000
                    tests.append([round((at(event) - spent) * 10), max(1, round(spent * 10)), int(event["exitCode"] == 0)])
            assert not waiting, name
            ends = offset + moment(events[-1]) - began
            jobs.append([round(offset * 10), round(ends * 10)])
            offset = ends
        used = sum(row[3] + row[4] for row in log)
        assert (len(log), used) == (calls, tokens), f"{way}: {len(log)} calls and {used} tokens, but {calls} and {tokens} were reported"
        cost = sum(row[3] * PRICE_IN + row[4] * PRICE_OUT for row in log)
        ways.append({"id": way, "lanes": lanes, "seconds": round(offset), "cost": round(cost, 4), "jobs": jobs, "log": sorted(log, key=lambda r: r[1]), "tests": tests})
        print(f"{way:6} {len(log):4} calls {used:9,} tokens  ${cost:.4f}  {offset / 60:.1f} min")

    about = []
    for job, words in JOBS.items():
        source = json.loads(git("show", f"HEAD:benchmarks/{job}/task.json"))["source"]
        about.append({"project": source["repo"].split("/")[1], "words": words, "link": source["link"]})
    OUT.write_text(json.dumps({"price": [PRICE_IN, PRICE_OUT], "kinds": kinds, "jobs": about, "ways": ways}, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{OUT.name}: {OUT.stat().st_size:,} bytes")


if __name__ == "__main__":
    main(sys.argv[1])
