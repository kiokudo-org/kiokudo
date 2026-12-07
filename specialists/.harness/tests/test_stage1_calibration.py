#!/usr/bin/env python3
"""Offline unit & edge-case tests for Milestone E Stage 1 (QG-01 Protocol & Calibration).

Tests:
1. `compile_ta_boolean`: empty/malformed inputs, hyphen/punctuation normalization, quotes, AND/OR/NOT/ANDNOT, nested parentheses.
2. `_translate_arxiv_ta`, `_translate_s2_boolean`, `semanticscholar` mocked pagination/bulk/subqueries, and `--execute` key guard.
3. Streaming `.bib.gz` & `.bib` reader (`_filter_acl_bib`): BibTeX `#` string concatenation, LaTeX macro unwrapping, `@proceedings` & undated filtering.
4. Stage 1 deliverables, `_extract_arxiv_id` (`arxiv.org/abs/...`), RBL-1 `source='search'` CSV <-> SQLite `'main'` mapping, `protocol_sha256 is None`, and 0 SQLite rows.
"""
from __future__ import annotations

from contextlib import closing
import csv
import gzip
import json
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

HARNESS_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = HARNESS_DIR.parent
ADAPTERS_DIR = HARNESS_DIR / "adapters"
PROTO_DIR = ROOT_DIR / "research" / "slr-v1" / "protocol"
TEMPLATE_DB = HARNESS_DIR / "state" / "slr_ledger.sqlite"

sys.path.insert(0, str(ADAPTERS_DIR))
sys.path.insert(0, str(PROTO_DIR))
from dedup_merge_adapter import _load_ext01_dedupe  # noqa: E402
import run_calibration as rc_mod  # noqa: E402
import search_ta_adapter as sa_mod  # noqa: E402
from search_ta_adapter import (  # noqa: E402
    _execute_plan,
    _filter_acl_bib,
    _strip_boolean_for_bm25,
    _translate_arxiv_ta,
    _translate_s2_boolean,
    build_request_plan,
    compile_ta_boolean,
    validate_ta_guard,
)


class Stage1CalibrationTests(unittest.TestCase):
    def test_01_boolean_evaluator_edge_cases(self):
        for bad_expr in ("   ", "()", "(museum OR art", "museum ) OR art", "museum OR ", "museum AND ", "NOT ", '""'):
            with self.assertRaises(ValueError, msg=f"Expected ValueError for malformed query: {bad_expr!r}"):
                compile_ta_boolean(bad_expr)

        # Hyphen and case normalization + phrase boundaries + NOT
        pred = compile_ta_boolean('("retrieval-augmented generation" OR museum) AND NOT photogrammetry')
        self.assertTrue(pred("A Retrieval Augmented Generation System for Virtual Art"))
        self.assertTrue(pred("Interactive Museum Question Answering"))
        self.assertFalse(pred("Museum 3D Photogrammetry Reconstruction"))
        self.assertFalse(pred("Retrieval-Augmented Systems Without the Last Word"))

        # Explicit ANDNOT binary operator (regression test for parser early-exit bug)
        p_andnot = compile_ta_boolean("museum ANDNOT photogrammetry")
        self.assertTrue(p_andnot("Interactive Museum Question Answering"))
        self.assertFalse(p_andnot("Museum 3D Photogrammetry Reconstruction"))

        # Word boundary check: 'art' must NOT match 'artifact' or 'smart'
        p_word = compile_ta_boolean("art AND museum")
        self.assertFalse(p_word("Smart museum guide"))
        self.assertTrue(p_word("Modern art museum collection"))

        # Implicit AND for space-separated keywords (backward compatibility with test_03)
        p_imp = compile_ta_boolean("citation verification retrieval")
        self.assertTrue(p_imp("We study retrieval and citation verification in QA."))
        self.assertFalse(p_imp("We study citation verification only."))

    def test_02_arxiv_and_s2_translation_mocked_execution_and_guards(self):
        with self.assertRaises(ValueError):
            validate_ta_guard("openalex_ta", "")
        with self.assertRaises(ValueError):
            validate_ta_guard("openalex_ta", "https://api.openalex.org/works?search=rag")
        with self.assertRaises(ValueError):
            validate_ta_guard("arxiv_ta", "all:museum AND ti:rag")

        tr = _translate_arxiv_ta('(museum OR "cultural heritage") AND "question answering" NOT 3d')
        self.assertIn("(ti:museum OR abs:museum)", tr)
        self.assertIn('(ti:"cultural heritage" OR abs:"cultural heritage")', tr)
        self.assertIn("ANDNOT", tr)
        ax_plan = build_request_plan("arxiv_ta", "museum", "2016-01-01", "2026-12-06", 25)
        self.assertTrue(ax_plan["url"].startswith("https://export.arxiv.org/api/query?"))

        bm25 = _strip_boolean_for_bm25('(museum OR "cultural heritage") AND ("question answering" OR museum)')
        self.assertIn("cultural heritage", bm25)
        self.assertNotIn("AND", bm25.split())

        # S2 short subquery preserves exact quotes & hits /paper/search; Boolean OR hits /paper/search/bulk
        s2_short = build_request_plan("semanticscholar", 'museum "question answering"', "2016-01-01", "2026-12-06", 120)
        self.assertEqual(s2_short["s2_mode"], "short_subquery")
        self.assertIn("/graph/v1/paper/search?", s2_short["url"])
        self.assertIn("question+answering", s2_short["url"])

        s2_bool_str = _translate_s2_boolean('(museum OR "cultural heritage") AND "question answering" ANDNOT 3d')
        self.assertEqual(s2_bool_str, '( museum | "cultural heritage" ) + "question answering" + - 3d')
        s2_bulk = build_request_plan("semanticscholar", '(museum OR "cultural heritage") AND "question answering"', "2016-01-01", "2026-12-06", 50)
        self.assertEqual(s2_bulk["s2_mode"], "bulk_boolean")
        self.assertIn("/graph/v1/paper/search/bulk?", s2_bulk["url"])

        # Mocked S2 bulk + decomposed subquery union execution
        fake_bulk_page = json.dumps({
            "total": 2,
            "data": [
                {"title": "Museum Question Answering with Citations", "abstract": "Grounded museum QA.", "year": 2025,
                 "authors": [{"name": "Le, A"}], "venue": "ACL", "externalIds": {"DOI": "10.1000/s2a"}, "url": "https://s2/1"},
                {"title": "Off-topic Paper", "abstract": "No matching phrase.", "year": 2025, "authors": [], "externalIds": {}, "url": "https://s2/2"},
            ],
        }).encode("utf-8")
        with mock.patch.object(sa_mod, "_http_get_bytes", return_value=fake_bulk_page), mock.patch.object(sa_mod.time, "sleep"):
            rep, rows = _execute_plan(s2_bulk, '(museum OR "cultural heritage") AND "question answering"', "2016-01-01", "2026-12-06", 50, None)
            self.assertEqual(rep, 2)
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["doi"], "10.1000/s2a")

        ext01 = _load_ext01_dedupe()
        with tempfile.TemporaryDirectory() as td, mock.patch.object(sa_mod, "_http_get_bytes", return_value=fake_bulk_page), mock.patch.object(rc_mod.time, "sleep"):
            s2_union = rc_mod.run_s2_decomposed_subqueries(
                Path(td), "Q1_test", '(museum OR "cultural heritage") AND "question answering"',
                ['museum "question answering"', '"cultural heritage" "question answering"'],
                "2016-01-01", "2026-12-06", 50, Path(td) / "dummy.bib", ext01, refresh=True,
            )
            self.assertEqual(s2_union["retrieved_hits"], 1)  # Deduplicated across both subqueries!
            self.assertEqual(len(s2_union["subquery_runs"]), 2)

            # --execute with semanticscholar and no S2_API_KEY must fail closed (rc=2)
            env_no_s2 = {k: v for k, v in __import__("os").environ.items() if k != "S2_API_KEY"}
            bad_exec = subprocess.run(
                [sys.executable, "-B", "-X", "utf8", str(ADAPTERS_DIR / "search_ta_adapter.py"),
                 "--query", 'museum "question answering"', "--sources", "semanticscholar",
                 "--outdir", str(Path(td) / "raw"), "--db", str(Path(td) / "x.db"), "--execute"],
                capture_output=True, text=True, encoding="utf-8", env=env_no_s2,
            )
            self.assertEqual(bad_exec.returncode, 2)
            self.assertIn("MISSING_S2_API_KEY", bad_exec.stderr)

    def test_03_streaming_bib_gz_concat_latex_and_readonly_calibrate(self):
        bib_content = (
            '@proceedings{nodalida2025frontmatter,\n'
            '  title = "Proceedings of the Museum Question Answering Workshop",\n'
            '  year = "2025"\n'
            '}\n'
            '@inproceedings{ramos2025museum,\n'
            '  title = "Context or Retrieval? Evaluating {RAG} Methods for Art and Museum {QA} System",\n'
            '  author = "Ramos-Varela, Samuel and D\'Haro, Luis",\n'
            '  month = may # " 31--2 " # jun,\n'
            '  year = "2025",\n'
            '  booktitle = "IWSDS",\n'
            '  doi = "10.18653/v1/2025.iwsds-1.10",\n'
            '  url = "https://aclanthology.org/2025.iwsds-1.10/",\n'
            '  abstract = "In domains such as art and \\emph{museums}, \\textbf{R}etrieval-\\textbf{A}ugmented \\textbf{G}eneration (RAG) helps at \\url{https://github.com/org/repo}."\n'
            '}\n'
            '@inproceedings{old2012concat,\n'
            '  title = "Old Museum Question Answering",\n'
            '  author = "Old, Author",\n'
            '  month = oct # "--" # nov,\n'
            '  year = "2012",\n'
            '  abstract = "Museum question answering before 2016 window."\n'
            '}\n'
            '@inproceedings{undated_entry,\n'
            '  title = "Undated Museum Question Answering",\n'
            '  author = "Anon, A",\n'
            '  abstract = "Museum question answering without year."\n'
            '}\n'
        )
        with tempfile.TemporaryDirectory() as td:
            gz_path = Path(td) / "sample.bib.gz"
            with gzip.open(gz_path, "wt", encoding="utf-8") as fh:
                fh.write(bib_content)

            total, rows = _filter_acl_bib(
                gz_path,
                '(museum OR museums) AND ("question answering" OR "retrieval-augmented generation")',
                2016,
                2026,
                max_results=10,
            )
            self.assertEqual(total, 1)
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["year"], "2025")
            self.assertEqual(rows[0]["doi"], "10.18653/v1/2025.iwsds-1.10")
            self.assertEqual(rows[0]["url"], "https://aclanthology.org/2025.iwsds-1.10/")
            self.assertIn("Retrieval-Augmented Generation", rows[0]["abstract"])
            self.assertIn("https://github.com/org/repo", rows[0]["abstract"])
            self.assertNotIn("\\textbf", rows[0]["abstract"])
            self.assertNotIn("\\urlhttps", rows[0]["abstract"])

            # CLI --calibrate must NOT require --outdir, must skip S2 cleanly if key absent, and must NOT touch SQLite
            env_clean = {k: v for k, v in __import__("os").environ.items() if k != "S2_API_KEY"}
            res = subprocess.run(
                [
                    sys.executable, "-B", "-X", "utf8", str(ADAPTERS_DIR / "search_ta_adapter.py"),
                    "--query", '(museum OR museums) AND "retrieval-augmented generation"',
                    "--sources", "acl_anthology_bib,semanticscholar",
                    "--acl-bib", str(gz_path),
                    "--calibrate",
                ],
                capture_output=True,
                text=True,
                encoding="utf-8",
                env=env_clean,
            )
            self.assertEqual(res.returncode, 0, msg=res.stderr)
            out = json.loads(res.stdout)
            self.assertEqual(out["mode"], "calibrate_readonly")
            self.assertEqual(out["runs"][0]["reported_hits"], 1)
            self.assertEqual(out["runs"][1]["status"], "SKIPPED_NO_S2_API_KEY")

    def test_04_qg01_deliverables_arxiv_id_and_csv_source_search_mapping(self):
        # Verify _extract_arxiv_id handles arxiv.org/abs, arxiv.org/pdf, http versioned URLs, and DataCite arXiv DOIs
        self.assertEqual(rc_mod._extract_arxiv_id("https://arxiv.org/abs/2506.08500"), "2506.08500")
        self.assertEqual(rc_mod._extract_arxiv_id("http://arxiv.org/abs/2506.08500v2"), "2506.08500")
        self.assertEqual(rc_mod._extract_arxiv_id("https://arxiv.org/pdf/2610.28340"), "2610.28340")
        self.assertEqual(rc_mod._extract_arxiv_id("10.48550/arXiv.2411.06037"), "2411.06037")

        for fname in ("review-protocol.md", "ie_criteria.md", "search-strings.md", "calibration_report.json"):
            p = PROTO_DIR / fname
            self.assertTrue(p.exists(), f"Missing Stage 1 QG-01 deliverable: {p}")
            self.assertGreater(p.stat().st_size, 500, f"Deliverable unexpectedly empty/tiny: {p}")

        cal = json.loads((PROTO_DIR / "calibration_report.json").read_text(encoding="utf-8"))
        self.assertIsNone(cal["protocol_sha256"], "protocol_sha256 must stay unlocked (None) until human QG-01 approval")
        self.assertEqual(cal["independent_human_review"], "NOT_MET (solo researcher)")
        self.assertTrue(cal["qg01_readiness_check"]["core_seed_recall_materially_above_8_of_14"])
        self.assertTrue(cal["qg01_readiness_check"]["hit_volume_screenable_lt_5000"])
        self.assertFalse(cal["qg01_readiness_check"]["human_protocol_lock_signed"])
        self.assertEqual(len(cal["seed_recall_matrix_29"]), 29)
        by_pid = {row["paper_id"]: row for row in cal["seed_recall_matrix_29"]}
        self.assertIn("arxiv_ta", by_pid["P049"]["matched_sources"])

        # Verify dedup_merge_adapter emits RBL-1 `source=search` in 01_all_records.csv while storing `source='main'` in SQLite
        with tempfile.TemporaryDirectory() as td:
            tmp = Path(td)
            db = tmp / "ledger.sqlite"
            log = tmp / "audit.jsonl"
            shutil.copyfile(TEMPLATE_DB, db)
            with closing(sqlite3.connect(db)) as conn:
                conn.execute(
                    """INSERT INTO search_runs VALUES
                       ('RUN-T1', 'OpenAlex', 'title_and_abstract.search:museum', 'title_abstract',
                        '2016-01-01..2026-12-06', '2026-12-06', 1, 1, 'r.json', ?, 'v1.0', 'completed')""",
                    ("d" * 64,),
                )
                conn.commit()
            raw_j = tmp / "r.json"
            raw_j.write_text(json.dumps({
                "run_id": "RUN-T1", "source": "OpenAlex", "query_verbatim": "q", "retrieved_date": "2026-12-06",
                "records": [{"database": "OpenAlex", "title": "Museum RAG Test", "authors": "Vo, B", "year": "2025",
                             "venue": "ACL", "doi": "10.1000/t1", "abstract": "Grounded museum QA.", "url": "https://doi.org/10.1000/t1"}],
            }), encoding="utf-8")
            out_csv = tmp / "01_all_records.csv"
            dd = subprocess.run(
                [sys.executable, "-B", "-X", "utf8", str(ADAPTERS_DIR / "dedup_merge_adapter.py"),
                 str(raw_j), "-o", str(out_csv), "--summary", str(tmp / "s.json"), "--conflicts", str(tmp / "c.csv"),
                 "--default-source", "search", "--db", str(db), "--audit-log", str(log)],
                capture_output=True, text=True, encoding="utf-8",
            )
            self.assertEqual(dd.returncode, 0, msg=dd.stderr)
            with out_csv.open(encoding="utf-8", newline="") as fh:
                csv_rows = list(csv.DictReader(fh))
            self.assertEqual(csv_rows[0]["source"], "search")
            with closing(sqlite3.connect(db)) as conn:
                db_src = conn.execute("SELECT source FROM records WHERE record_id='R0001'").fetchone()[0]
            self.assertEqual(db_src, "main")

        state = json.loads((HARNESS_DIR / "state" / "current_state.json").read_text(encoding="utf-8"))
        self.assertIsNone(state["protocol_sha256"], "current_state.json protocol_sha256 must stay null before human lock")

        # Verify zero formal Stage 2/5 rows written to slr_ledger.sqlite during Stage 1
        with closing(sqlite3.connect(HARNESS_DIR / "state" / "slr_ledger.sqlite")) as conn:
            for tbl in ("search_runs", "records", "screening_v1", "fulltext_v2", "evidence_rows"):
                cnt = conn.execute(f"SELECT COUNT(*) FROM {tbl}").fetchone()[0]
                self.assertEqual(cnt, 0, f"Stage 1 must not write rows into {tbl}, found {cnt}")


if __name__ == "__main__":
    unittest.main(verbosity=2)
