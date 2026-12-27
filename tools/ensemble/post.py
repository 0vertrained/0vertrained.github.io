#!/usr/bin/env python3
"""Packs what the post about one agent draws, into site/data/one-agent.json:

    python3 tools/ensemble/post.py <a clone of 0vertrained/Ensemble, with its live-runs branch fetched>

`costs` is what each of the same 11 jobs cost with one agent alone and with the whole team, from Switchyard's ledger of
that run. `calls` is every call to the model in the run of all 27 real changes, a letter for each in the order they came:
a for the agent, r for its reviewer, t for anyone on the team once the job had been handed over. Both are checked against
the totals that the runs reported themselves.
"""

import json
import subprocess
import sys
from pathlib import Path

from ways import JOBS

OUT = Path(__file__).resolve().parents[2] / "site/data/one-agent.json"
BRANCH = "origin/live-runs"
BOTH = "20261225-035357-benchmark6"
ALL = "20261227-052519-benchmark11"


def main(repo):
    def show(path):
        return subprocess.run(["git", "-C", repo, "show", f"{BRANCH}:runs/{path}"], capture_output=True, text=True, check=True).stdout

    spent = {s["session"].split(":")[-1]: s for s in json.loads(show(f"{BOTH}/switchyard.json"))["sessions"]}
    costs = [[f"{job.split('-')[0]}: {words}", spent[f"{job}-alone"]["costUsd"], spent[job]["costUsd"]] for job, words in JOBS.items()]
    costs.sort(key=lambda row: -row[2])
    alone, team = (sum(row[i] for row in costs) for i in (1, 2))
    assert (round(alone, 2), round(team, 2)) == (0.11, 0.49), (alone, team)

    calls = []
    for task in json.loads(show(f"{ALL}/benchmark.json"))["tasks"]:
        given, marks = False, ""
        for event in map(json.loads, show(f"{ALL}/{task['id']}/events.jsonl").splitlines()):
            if event["type"] == "handed.over":
                given = True
            elif event["type"] == "model.responded":
                marks += "t" if given else "r" if event["agent"] == "reviewer" else "a"
        assert len(marks) == task["modelCalls"], task["id"]
        calls.append([task["title"], marks])
    assert len(calls) == 27 and sum(len(marks) for _, marks in calls) == 240

    OUT.write_text(json.dumps({"costs": costs, "calls": calls}, indent=1, ensure_ascii=False) + "\n")
    print(f"{OUT.name}: one agent ${alone:.3f}, the team ${team:.3f}; {sum(len(m) for _, m in calls)} calls on {len(calls)} jobs, "
          f"{sum('t' in m for _, m in calls)} of them handed to the team")


if __name__ == "__main__":
    main(sys.argv[1])
