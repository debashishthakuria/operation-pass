#!/usr/bin/env python3
"""Stamp a build id into the pages, the service worker and build.json.

Usage: python3 stamp.py 20261218-1300
With no argument the current local time is used.
"""
import datetime
import json
import pathlib
import re
import sys


def main():
    root = pathlib.Path(__file__).resolve().parent
    build = sys.argv[1] if len(sys.argv) > 1 else datetime.datetime.now().strftime("%Y%m%d-%H%M")
    for name in ("index.html", "tminus.html"):
        path = root / name
        text = path.read_text()
        text = re.sub(r"(?<=\?v=)[0-9]{8}-[0-9]{4}", build, text)
        text = re.sub(r'data-build="[^"]*"', 'data-build="%s"' % build, text)
        path.write_text(text)
    sw = root / "sw.js"
    text = sw.read_text()
    text = re.sub(r'const BUILD = "[^"]*";', 'const BUILD = "%s";' % build, text)
    sw.write_text(text)
    (root / "build.json").write_text(json.dumps({"build": build}, indent=2) + "\n")
    print("stamped " + build)


if __name__ == "__main__":
    main()
