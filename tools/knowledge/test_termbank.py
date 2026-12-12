import sys
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import termbank

FIXTURE = HERE / "fixtures" / "termbank-small.xml"

PREFERRED_LAST = """<?xml version="1.0"?>
<martif type="TBX-Basic" xml:lang="en-US">
  <martifHeader>
    <fileDesc>
      <sourceDesc>
        <p>Socialstyrelsens termbank 9.9.9, 2030-01-02</p>
      </sourceDesc>
    </fileDesc>
  </martifHeader>
  <text>
    <body>
      <termEntry>
        <note>publicerad</note>
        <langSet xml:lang="swe" id="1">
          <descrip type="definition">en definition</descrip>
          <tig>
            <term>fel</term>
            <termNote type="administrativeStatus">avrådd</termNote>
          </tig>
          <tig>
            <term>rätt</term>
            <termNote type="administrativeStatus">rekommenderad</termNote>
          </tig>
        </langSet>
      </termEntry>
    </body>
  </text>
</martif>
"""


class ParseTest(unittest.TestCase):
    def setUp(self):
        self.snapshot = termbank.parse_file(FIXTURE)

    def test_parse_reads_release_and_date(self):
        self.assertEqual(self.snapshot["release"], "4.3.6")
        self.assertEqual(self.snapshot["date"], "2025-12-17")
        self.assertEqual(self.snapshot["source"], "Socialstyrelsens termbank")
        self.assertEqual(self.snapshot["licence"], "CC0")
        self.assertEqual(self.snapshot["url"], termbank.DEFAULT_URL)
        self.assertEqual(
            list(self.snapshot), ["source", "release", "date", "licence", "url", "terms"]
        )

    def test_parse_reads_term_definition_and_id(self):
        remiss = self.snapshot["terms"][1]
        self.assertEqual(remiss["id"], "15517138816668")
        self.assertEqual(remiss["term"], "remiss")
        self.assertEqual(
            remiss["definition"],
            "vårdbegäran från hälso- och sjukvårdspersonal som utgör beställning av tjänst "
            "eller begäran om övertagande av vårdansvar för en patient",
        )
        self.assertEqual(remiss["synonyms"], [])
        self.assertEqual(remiss["status"], "rekommenderad")
        self.assertIsNone(remiss["source"])
        self.assertEqual(
            list(remiss), ["id", "term", "synonyms", "status", "definition", "source"]
        )

    def test_parse_picks_the_recommended_term(self):
        first = self.snapshot["terms"][0]
        self.assertEqual(first["term"], "vårdkontaktsorsak")
        self.assertEqual(first["synonyms"], ["besöksorsak"])
        self.assertEqual(first["status"], "rekommenderad")

        snapshot = termbank.parse_bytes(PREFERRED_LAST.encode("utf-8"))
        self.assertEqual(snapshot["terms"][0]["term"], "rätt")
        self.assertEqual(snapshot["terms"][0]["synonyms"], ["fel"])

    def test_parse_skips_unpublished(self):
        self.assertEqual(
            [term["term"] for term in self.snapshot["terms"]],
            ["vårdkontaktsorsak", "remiss"],
        )

    def test_parse_ignores_doctype(self):
        self.assertIn(b"<!DOCTYPE", FIXTURE.read_bytes())
        with mock.patch("urllib.request.urlopen", side_effect=AssertionError("network")):
            snapshot = termbank.parse_file(FIXTURE)
        self.assertEqual(len(snapshot["terms"]), 2)


class LookupTest(unittest.TestCase):
    def setUp(self):
        self.snapshot = termbank.parse_file(FIXTURE)

    def test_lookup_matches_synonyms_case_insensitively(self):
        vardkontakt = self.snapshot["terms"][0]
        remiss = self.snapshot["terms"][1]
        words = ["REMISS", "BesöksOrsak", "vårdcentral", "remis"]
        self.assertEqual(
            termbank.lookup(self.snapshot, words),
            {
                "REMISS": {
                    "id": remiss["id"],
                    "term": remiss["term"],
                    "definition": remiss["definition"],
                },
                "BesöksOrsak": {
                    "id": vardkontakt["id"],
                    "term": vardkontakt["term"],
                    "definition": vardkontakt["definition"],
                },
                "vårdcentral": None,
                "remis": None,
            },
        )
        self.assertEqual(list(termbank.lookup(self.snapshot, words)), words)


if __name__ == "__main__":
    unittest.main()
