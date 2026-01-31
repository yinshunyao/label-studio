#!/usr/bin/env python3
# Script to update level-2 ids in scenario.json so they start with their parent L1 id.
import json
from pathlib import Path

p = Path("/Users/shunyaoyin/Documents/code/other/ls/label-studio/label_studio/core/scenario.json")
text = p.read_text(encoding="utf-8")
lines = text.splitlines()
# Remove leading comment lines starting with //
data_lines = [l for l in lines if not l.strip().startswith("//")]
json_text = "\n".join(data_lines)
items = json.loads(json_text)

changed = []
for it in items:
    if it.get("level") == 2:
        parent = it.get("parent_scenario")
        orig_id = it.get("id")
        if parent and isinstance(parent, str):
            # last segment of orig id after last '-'
            last = orig_id.split("-")[-1]
            new_id = f"{parent}-{last}"
            if orig_id != new_id:
                changed.append((orig_id, new_id))
                it["id"] = new_id

if changed:
    # backup
    bak = p.with_suffix(".json.bak")
    bak.write_text(text, encoding="utf-8")
    # write file with original leading comment (preserve any leading comment lines)
    leading_comments = [l for l in lines if l.strip().startswith("//")]
    out = "\n".join(leading_comments + [json.dumps(items, ensure_ascii=False, indent=2)]) + "\n"
    p.write_text(out, encoding="utf-8")

print(f"Updated {len(changed)} ids")
for o,n in changed:
    print(o, "->", n)

