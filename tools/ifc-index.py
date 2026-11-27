#!/usr/bin/env python3
"""Build a Clashflow element index from one or more IFC files.

The index maps each element's IfcGuid to its IFC type, building storey and
name. Clashflow uses it to add storey and discipline to BCF topics. The IFC
model stays on your computer: only this small JSON file is uploaded.

    pip install ifcopenshell
    python tools/ifc-index.py ARCH.ifc STR.ifc MEP.ifc -o element-index.json

Output format: { "<IfcGuid>": { "t": "IfcColumn", "s": "Level 3", "n": "C-3-B4" } }
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

try:
    import ifcopenshell
    import ifcopenshell.util.element as element_util
except ImportError:  # pragma: no cover
    sys.exit("ifcopenshell is required: pip install ifcopenshell")


def storey_of(element) -> str | None:
    """Walks up the spatial containment / decomposition tree to the storey."""
    seen = set()
    current = element
    while current is not None and current.id() not in seen:
        seen.add(current.id())
        if current.is_a("IfcBuildingStorey"):
            return current.Name or current.LongName or None
        container = element_util.get_container(current)
        if container is None:
            container = element_util.get_aggregate(current)
        current = container
    return None


def index_file(path: Path, out: dict[str, dict[str, str]]) -> int:
    model = ifcopenshell.open(str(path))
    count = 0
    for el in model.by_type("IfcElement"):
        guid = getattr(el, "GlobalId", None)
        if not guid:
            continue
        entry: dict[str, str] = {"t": el.is_a()}
        storey = storey_of(el)
        if storey:
            entry["s"] = storey
        name = el.Name or getattr(el, "Tag", None)
        if name:
            entry["n"] = str(name)[:80]
        out[guid] = entry
        count += 1
    return count


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("ifc", nargs="+", type=Path, help="IFC files (architecture, structure, MEP…)")
    parser.add_argument("-o", "--output", type=Path, default=Path("element-index.json"))
    args = parser.parse_args()

    index: dict[str, dict[str, str]] = {}
    for path in args.ifc:
        n = index_file(path, index)
        print(f"{path.name}: {n} elements", file=sys.stderr)
    args.output.write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_kb = args.output.stat().st_size / 1024
    print(f"wrote {len(index)} elements to {args.output} ({size_kb:.0f} KB)", file=sys.stderr)


if __name__ == "__main__":
    main()
