#!/usr/bin/env python3
"""Compares the de-identifier in the page with the one it was ported from, over the same texts.

    python3 tools/caduceus/deid.py <a checkout of 0vertrained/Caduceus, with its .venv>

The texts are the ones Caduceus's own tests use, for every case it has: the facts it sends with every identifier it
knows planted in them, the lines that write one the way people do, and phrases that hold none. Then the three made-up
notes of the case study, with and without lines that try to get past it. Fails if one character differs.
"""

import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
ORIGINAL = r"""
import json, sqlite3, sys
from datetime import UTC, date, datetime
from pathlib import Path
from caduceus.app_factory import Settings, build_services
from caduceus.deid.safe_harbor import DeidentificationFailed, PatientContext, SafeHarborDeidentifier
from caduceus.drafting import _facts, patient_context
from caduceus.seed import seed
KEY = b"a key of at least thirty-two bytes, for a test"
deid, out = SafeHarborDeidentifier(KEY), []
def run(text, ctx):
    patient = {"names": ctx.names, "born": ctx.birth_date and ctx.birth_date.isoformat(), "address": ctx.address_lines,
               "city": ctx.city, "zip": ctx.postal_code, "phones": ctx.phones, "emails": ctx.emails, "records": ctx.record_numbers}
    try:
        out.append({"text": text, "patient": patient, "out": deid.deidentify(text, ctx).text})
    except DeidentificationFailed:
        out.append({"text": text, "patient": patient, "out": None})
services = build_services(Settings(data_dir=Path("data"), db_path=":memory:", auth_mode="dev", deid_key=KEY.decode()),
                          conn=sqlite3.connect(":memory:", check_same_thread=False))
seed(services, now=datetime(2026, 10, 29, 19, tzinfo=UTC))
for case in services.cases.all():
    patient = services.store.record(case.patient_id).patient
    ctx = patient_context(patient)
    run(_facts(case, patient) + "\nContact: " + "; ".join(v for _, v in ctx.known_values()), ctx)
for split in ("dev", "heldout"):
    lines = json.loads(Path("data/deid/as-written.json").read_text())[split]
    patients = [PatientContext(**p | {"birth_date": date.fromisoformat(p["birth_date"])}) for p in lines["patients"]]
    for line in lines["lines"]:
        run(line["text"], patients[line["patient"]])
for note in json.load(sys.stdin):
    p = note["patient"]
    run(note["text"], PatientContext(p["names"], date.fromisoformat(p["born"]), p.get("address", []), p.get("city"), p.get("zip"),
                                     p.get("phones", []), p.get("emails", []), p.get("records", [])))
print(json.dumps(out))
"""
PORT = """
import { deidentify } from %s;
let input = "";
for await (const part of process.stdin) input += part;
const all = JSON.parse(input);
let [found, bad] = [0, 0];
for (const { text, patient, out } of all) {
  const made = deidentify(text, patient);
  found += made.marks.length;
  if ((made.refused ? null : made.text) !== out) {
    bad++;
    console.log(`DIFFERS\\n  text:     ${text}\\n  original: ${out}\\n  port:     ${made.refused ? "refused, " : ""}${made.text}`);
  }
}
console.log(`${all.length} texts, ${found} identifiers found, ${bad} differ`);
process.exit(bad ? 1 : 0);
"""

if __name__ == "__main__":
    repo = Path(sys.argv[1]).resolve()
    notes = json.loads((ROOT / "assets/data/caduceus-notes.json").read_text())
    lines = json.loads((HERE / "lines.json").read_text())
    texts = [{"text": note["text"], "patient": note["patient"]} for note in notes]
    texts += [{"text": f"{note['text']} {line}", "patient": note["patient"]} for note in notes for line in lines]
    original = subprocess.run([repo / ".venv/bin/python", "-c", ORIGINAL], cwd=repo, input=json.dumps(texts), capture_output=True, text=True, check=False)
    if original.returncode:
        sys.exit(original.stderr)
    port = PORT % json.dumps((ROOT / "assets/js/parts/safe-harbor.js").as_uri())
    done = subprocess.run(["node", "--input-type=module", "-e", port], input=original.stdout, text=True, check=False)
    sys.exit(done.returncode)
