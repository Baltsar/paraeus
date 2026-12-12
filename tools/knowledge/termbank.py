#!/usr/bin/env python3
"""Read Socialstyrelsens termbank (TBX) into a JSON snapshot, and look words up in it.

The termbank is CC0. Its file declares an external DTD, so the DOCTYPE line is
removed before ElementTree sees the bytes; nothing here fetches the DTD.

    python3 tools/knowledge/termbank.py fetch [--url URL] [--out DIR]
    python3 tools/knowledge/termbank.py parse <file.xml> --out DIR
    python3 tools/knowledge/termbank.py lookup --snapshot <json> --words <comma list> --out <file>
"""
import argparse
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

DEFAULT_URL = (
    "https://www.socialstyrelsen.se/siteassets/sharepoint-dokument/dokument-webb/"
    "ovrigt/socialstyrelsenstermbank_komplett.xml"
)
SOURCE = "Socialstyrelsens termbank"
LICENCE = "CC0"
XML_LANG = "{http://www.w3.org/XML/1998/namespace}lang"

DOCTYPE = re.compile(rb"<!DOCTYPE[^\[>]*(?:\[[\s\S]*?\])?[^>]*>", re.IGNORECASE)
HEADER = re.compile(r"^Socialstyrelsens termbank\s+(\S+)\s*,\s*(\S+)$")


def strip_doctype(raw):
    """Remove the document type declaration, with or without an internal subset."""
    return DOCTYPE.sub(b"", raw, count=1)


def read_text(element):
    """All text under an element, joined and trimmed; empty when the element is missing."""
    if element is None:
        return ""
    return "".join(element.itertext()).strip()


def swedish_lang_set(entry):
    for lang_set in entry.findall("langSet"):
        if lang_set.get(XML_LANG) == "swe":
            return lang_set
    return None


def read_entry(entry):
    """One published Swedish entry, or None when the entry is a draft or has no Swedish terms."""
    note = entry.find("note")
    if read_text(note).casefold() != "publicerad":
        return None
    lang_set = swedish_lang_set(entry)
    if lang_set is None:
        return None
    tigs = []
    for tig in lang_set.findall("tig"):
        term = read_text(tig.find("term"))
        if not term:
            continue
        status = read_text(tig.find("termNote[@type='administrativeStatus']"))
        tigs.append({"term": term, "status": status or None})
    if not tigs:
        return None
    preferred = next((tig for tig in tigs if tig["status"] == "rekommenderad"), tigs[0])
    return {
        "id": lang_set.get("id") or "",
        "term": preferred["term"],
        "synonyms": [tig["term"] for tig in tigs if tig is not preferred],
        "status": preferred["status"],
        "definition": read_text(lang_set.find("descrip[@type='definition']")),
        "source": read_text(lang_set.find("admin[@type='source']")) or None,
    }


def parse_bytes(raw, url=DEFAULT_URL):
    """Build the snapshot from the TBX bytes. Never touches the network."""
    root = ET.fromstring(strip_doctype(raw))
    header = root.find(".//sourceDesc/p")
    match = HEADER.match(read_text(header))
    if match is None:
        raise ValueError(f"cannot read release and date from {read_text(header)!r}")
    terms = []
    for entry in root.findall(".//termEntry"):
        term = read_entry(entry)
        if term is not None:
            terms.append(term)
    return {
        "source": SOURCE,
        "release": match.group(1),
        "date": match.group(2),
        "licence": LICENCE,
        "url": url,
        "terms": terms,
    }


def parse_file(path, url=DEFAULT_URL):
    return parse_bytes(Path(path).read_bytes(), url)


def fetch(url=DEFAULT_URL):
    with urllib.request.urlopen(url, timeout=120) as response:
        raw = response.read()
    return parse_bytes(raw, url)


def write_json(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as handle:
        json.dump(data, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    return path


def write_snapshot(snapshot, out_dir):
    return write_json(Path(out_dir) / f"{snapshot['release']}.json", snapshot)


def lookup(snapshot, words):
    """Map each word to its term, or to None. Whole string, ignoring case; synonyms count."""
    index = {}
    for term in snapshot["terms"]:
        for name in [term["term"], *term["synonyms"]]:
            index.setdefault(name.casefold(), term)
    found = {}
    for word in words:
        term = index.get(word.casefold())
        if term is None:
            found[word] = None
        else:
            found[word] = {
                "id": term["id"],
                "term": term["term"],
                "definition": term["definition"],
            }
    return found


def main(argv=None):
    parser = argparse.ArgumentParser(description="Socialstyrelsens termbank as a JSON snapshot.")
    commands = parser.add_subparsers(dest="command", required=True)

    fetch_parser = commands.add_parser("fetch", help="download the termbank and write <release>.json")
    fetch_parser.add_argument("--url", default=DEFAULT_URL)
    fetch_parser.add_argument("--out", default="tools/knowledge/termbank")

    parse_parser = commands.add_parser("parse", help="parse a local TBX file, without the network")
    parse_parser.add_argument("file")
    parse_parser.add_argument("--out", required=True)

    lookup_parser = commands.add_parser("lookup", help="look words up in a snapshot")
    lookup_parser.add_argument("--snapshot", required=True)
    lookup_parser.add_argument("--words", required=True)
    lookup_parser.add_argument("--out", default="tools/knowledge/care-words.json")

    args = parser.parse_args(argv)
    try:
        if args.command == "fetch":
            path = write_snapshot(fetch(args.url), args.out)
        elif args.command == "parse":
            path = write_snapshot(parse_file(args.file), args.out)
        else:
            with Path(args.snapshot).open(encoding="utf-8") as handle:
                snapshot = json.load(handle)
            words = [word.strip() for word in args.words.split(",") if word.strip()]
            path = write_json(args.out, lookup(snapshot, words))
    except (OSError, ValueError, ET.ParseError) as error:
        print(error, file=sys.stderr)
        return 1
    print(f"Wrote {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
