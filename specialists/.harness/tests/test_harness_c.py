#!/usr/bin/env python3
"""End-to-end offline smoke & unit test suite for Milestone C (.harness/).

Uses isolated temporary directories and temporary SQLite ledgers — zero network calls
and zero mutation of real workspace corpora.
"""
from __future__ import annotations

from contextlib import closing
import csv
import json
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import unittest

HARNESS_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = HARNESS_DIR.parent
ADAPTERS_DIR = HARNESS_DIR / "adapters"
ROUTER = HARNESS_DIR / "router.py"
TEMPLATE_DB = HARNESS_DIR / "state" / "slr_ledger.sqlite"


def run_py(script: Path, *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-B", "-X", "utf8", str(script), *args],
        capture_output=True,
        text=True,
        encoding="utf-8",
    )


class MilestoneCHarnessTests(unittest.TestCase):
    def test_01_router_loc_agents_budget_and_live_paths(self):
        router_lines = len(ROUTER.read_text(encoding="utf-8").splitlines())
        agents_lines = len((ROOT_DIR / "AGENTS.md").read_text(encoding="utf-8").splitlines())
        self.assertLess(router_lines, 150, f"router.py must stay <150 LOC, got {router_lines}")
        self.assertLessEqual(agents_lines, 120, f"AGENTS.md must stay <=120 lines, got {agents_lines}")
        self.assertTrue((HARNESS_DIR / "state" / "AGENTS.md.bak").exists())

        for flag_args in (["--status"], ["--check-paths"], ["--route", "stage_01_protocol_validation"], ["--context", "stage_01_protocol_validation"]):
            res = run_py(ROUTER, *flag_args)
            self.assertEqual(res.returncode, 0, msg=f"router {flag_args} failed: {res.stderr}\n{res.stdout}")
            data = json.loads(res.stdout)
            if flag_args == ["--check-paths"]:
                self.assertEqual(data["verdict"], "PASS")
                self.assertEqual(data["errors"], [])

    def test_02_live_locks_secrets_and_blocked_tools(self):
        vg = ADAPTERS_DIR / "verify_gate_runner.py"
        res = run_py(vg, "--check-locks", "--check-secrets")
        self.assertEqual(res.returncode, 0, msg=res.stderr + res.stdout)
        payload = json.loads(res.stdout)
        self.assertEqual(payload["locks"]["verdict"], "PASS")
        self.assertEqual(payload["secrets"]["verdict"], "PASS")

        # Blocked runtime & raw search base must be refused with rc=2
        b1 = run_py(vg, "--run-tool", "BLOCKED-CSW-API")
        self.assertEqual(b1.returncode, 2)
        b2 = run_py(vg, "--run-tool", "TOOL-SEARCH-BASE")
        self.assertEqual(b2.returncode, 2)

    def test_03_iss01_search_ta_guard_and_offline_acl_bib(self):
        sa = ADAPTERS_DIR / "search_ta_adapter.py"
        # Reject raw ?search= and arXiv all:
        bad_oa = run_py(sa, "--query", "?search=museum rag", "--sources", "openalex_ta", "--dry-run")
        self.assertEqual(bad_oa.returncode, 2)
        bad_ax = run_py(sa, "--query", "all:museum", "--sources", "arxiv_ta", "--dry-run")
        self.assertEqual(bad_ax.returncode, 2)

        # Valid dry run across all 5 sources without network
        ok_dry = run_py(sa, "--query", "museum retrieval augmented generation", "--sources",
                        "openalex_ta,acl_anthology_bib,crossref,semanticscholar,arxiv_ta", "--dry-run")
        self.assertEqual(ok_dry.returncode, 0, msg=ok_dry.stderr)
        plans = json.loads(ok_dry.stdout)["plans"]
        self.assertIn("title_and_abstract.search", plans[0]["url"])
        self.assertIn("ti%3A", plans[4]["url"])

        # Offline execution on synthetic ACL Anthology .bib
        with tempfile.TemporaryDirectory() as td:
            tmp = Path(td)
            db = tmp / "test.sqlite"
            log = tmp / "audit.jsonl"
            shutil.copyfile(TEMPLATE_DB, db)
            bib = tmp / "acl.bib"
            bib.write_text(
                '@inproceedings{gao2023alce,\n'
                '  title = {Enabling Large Language Models to Generate Text with Citations},\n'
                '  author = {Gao, Tianyu and Yen, Howard},\n'
                '  year = {2023},\n'
                '  booktitle = {EMNLP},\n'
                '  doi = {10.18653/v1/2023.emnlp-main.398},\n'
                '  abstract = {We propose ALCE benchmark for citation verification in retrieval-augmented generation.}\n'
                '}\n',
                encoding="utf-8",
            )
            exec_res = run_py(
                sa, "--query", "citation verification retrieval", "--sources", "acl_anthology_bib",
                "--acl-bib", str(bib), "--outdir", str(tmp / "raw"), "--db", str(db), "--audit-log", str(log), "--execute"
            )
            self.assertEqual(exec_res.returncode, 0, msg=exec_res.stderr)
            runs = json.loads(exec_res.stdout)["runs"]
            self.assertEqual(runs[0]["exported_hits"], 1)

    def test_04_full_pipeline_iss02_iss03_iss04_and_prisma_fail_closed(self):
        with tempfile.TemporaryDirectory() as td:
            tmp = Path(td)
            db = tmp / "ledger.sqlite"
            log = tmp / "audit.jsonl"
            shutil.copyfile(TEMPLATE_DB, db)

            # Verify SQLite hard CHECK rejects missing-abstract EXCLUDE directly
            with closing(sqlite3.connect(db)) as conn:
                conn.execute("PRAGMA foreign_keys = ON;")
                conn.execute(
                    """INSERT INTO search_runs VALUES
                       ('RUN-TEST-01', 'OpenAlex', 'title_and_abstract.search:museum', 'title_abstract',
                        '2016-01-01..2026-12-06', '2026-12-06', 6, 6, 'raw1.json', ?, 'v1.0', 'completed')""",
                    ("a" * 64,),
                )
                conn.execute(
                    """INSERT INTO records VALUES
                       ('TMP1', 'RUN-TEST-01', 'OpenAlex', 'main', 'Blank Abstract Paper', 'Nguyen, A', '2024',
                        'Venue', '10.1000/tmp1', '', '', 'q', '2026-12-06', '', '10.1000/tmp1', 'blank abstract paper', 'UNIQUE', 'TMP1', NULL)"""
                )
                with self.assertRaises(sqlite3.IntegrityError):
                    conn.execute(
                        """INSERT INTO screening_v1 (record_id, run_tag, abstract_present, ai_recommendation)
                           VALUES ('TMP1', 'v1', 0, 'EXCLUDE')"""
                    )
                conn.rollback()

            # Prepare 2 logged search runs totaling 7 raw records (1 exact DOI dup, 2 CONFLICTING_DOI, 1 missing abstract, 1 ALCE method, 2 clear excludes)
            with closing(sqlite3.connect(db)) as conn:
                conn.execute(
                    """INSERT INTO search_runs VALUES
                       ('RUN-OA-01', 'OpenAlex', 'title_and_abstract.search:museum OR citation', 'title_abstract',
                        '2016-01-01..2026-12-06', '2026-12-06', 5, 5, 'oa.json', ?, 'v1.0', 'completed')""",
                    ("b" * 64,),
                )
                conn.execute(
                    """INSERT INTO search_runs VALUES
                       ('RUN-ACL-01', 'ACL Anthology', 'ACL_BIB_TA(citation)', 'title_abstract_bib',
                        '2016-01-01..2026-12-06', '2026-12-06', 2, 2, 'acl.json', ?, 'v1.0', 'completed')""",
                    ("c" * 64,),
                )
                conn.commit()

            oa_json = tmp / "oa.json"
            oa_json.write_text(json.dumps({
                "run_id": "RUN-OA-01",
                "source": "OpenAlex",
                "query_verbatim": "title_and_abstract.search:museum OR citation",
                "retrieved_date": "2026-12-06",
                "records": [
                    {"database": "OpenAlex", "title": "Vietnamese Museum Question Answering with Grounded Evidence", "authors": "Tran, Minh", "year": "2025", "venue": "JCH", "doi": "10.1000/mus1", "abstract": "We build an evidence-grounded museum QA benchmark in Vietnamese.", "url": "https://doi.org/10.1000/mus1"},
                    {"database": "OpenAlex", "title": "Enabling LLMs to Generate Text with Citations", "authors": "Gao, Tianyu", "year": "2023", "venue": "EMNLP", "doi": "10.18653/alce", "abstract": "We introduce ALCE for evaluating citation support in RAG systems.", "url": "https://doi.org/10.18653/alce"},
                    {"database": "OpenAlex", "title": "Heritage Artifact Metadata Note Without Abstract", "authors": "Le, Hoa", "year": "2024", "venue": "VNArch", "doi": "10.1000/noabs", "abstract": "", "url": "https://doi.org/10.1000/noabs"},
                    {"database": "OpenAlex", "title": "Conflict Study on Bronze Drum Provenance", "authors": "Pham, Quang", "year": "2024", "venue": "ConfA", "doi": "10.1000/conf-v1", "abstract": "Preprint version investigating conflicting museum records.", "url": "https://doi.org/10.1000/conf-v1"},
                    {"database": "OpenAlex", "title": "Photogrammetry 3D Mesh Compression for Statues", "authors": "Smith, John", "year": "2022", "venue": "CVPR", "doi": "10.1000/mesh", "abstract": "Pure 3D point cloud mesh compression without language or QA.", "url": "https://doi.org/10.1000/mesh"},
                ],
            }), encoding="utf-8")

            acl_json = tmp / "acl.json"
            acl_json.write_text(json.dumps({
                "run_id": "RUN-ACL-01",
                "source": "ACL Anthology",
                "query_verbatim": "ACL_BIB_TA(citation)",
                "retrieved_date": "2026-12-06",
                "records": [
                    # Exact DOI duplicate of ALCE -> EC-D
                    {"database": "ACL Anthology", "title": "Enabling LLMs to Generate Text with Citations", "authors": "Gao, Tianyu", "year": "2023", "venue": "EMNLP", "doi": "https://doi.org/10.18653/ALCE", "abstract": "We introduce ALCE for evaluating citation support in RAG systems.", "url": "https://aclanthology.org/alce"},
                    # Same title/author/year as Pham 2024 but DIFFERENT DOI -> CONFLICTING_DOI (kept separate!)
                    {"database": "ACL Anthology", "title": "Conflict Study on Bronze Drum Provenance", "authors": "Pham, Quang", "year": "2024", "venue": "JournalB", "doi": "10.1000/conf-v2", "abstract": "Journal version investigating conflicting museum records.", "url": "https://doi.org/10.1000/conf-v2"},
                ],
            }), encoding="utf-8")

            # ISS-03: Dedup & 13-col output
            out_csv = tmp / "01_all_records.csv"
            sum_json = tmp / "dedup_summary.json"
            conf_csv = tmp / "conflict_report.csv"
            dd = run_py(
                ADAPTERS_DIR / "dedup_merge_adapter.py", str(oa_json), str(acl_json),
                "-o", str(out_csv), "--summary", str(sum_json), "--conflicts", str(conf_csv),
                "--db", str(db), "--audit-log", str(log),
            )
            self.assertEqual(dd.returncode, 0, msg=dd.stderr + dd.stdout)
            dd_sum = json.loads(sum_json.read_text(encoding="utf-8"))
            self.assertEqual(dd_sum["raw_records_total"], 7)
            self.assertEqual(dd_sum["ec_d_duplicates_removed"], 1)
            self.assertEqual(dd_sum["unique_records_emitted"], 6)
            self.assertEqual(dd_sum["conflicting_doi_count"], 2)

            # Verify QG-03 13-column check passes
            vg_c = run_py(ADAPTERS_DIR / "verify_gate_runner.py", "--db", str(db), "--audit-log", str(log),
                          "--check-corpus", str(out_csv), "--summary", str(sum_json))
            self.assertEqual(vg_c.returncode, 0, msg=vg_c.stderr + vg_c.stdout)

            # Read assigned record IDs by DOI
            with out_csv.open(encoding="utf-8", newline="") as fh:
                rows_01 = list(csv.DictReader(fh))
            by_doi = {r["doi"]: r["record_id"] for r in rows_01}
            rid_alce = by_doi["10.18653/alce"]
            rid_mus = by_doi["10.1000/mus1"]
            rid_noabs = by_doi["10.1000/noabs"]
            rid_mesh = by_doi["10.1000/mesh"]
            rid_c1 = by_doi["10.1000/conf-v1"]
            rid_c2 = by_doi["10.1000/conf-v2"]

            # ISS-04: Stage AI proposals (ALCE method=INCLUDE, fabricated quote -> INVALID, missing abstract -> forced UNSURE even if AI proposed EXCLUDE!)
            props = tmp / "proposals.jsonl"
            props.write_text("\n".join([
                json.dumps({"record_id": rid_alce, "ai_recommendation": "INCLUDE", "ai_reason_code": "IC-I", "ai_stream": "method", "ai_quote_verbatim": "evaluating citation support in RAG systems"}),
                json.dumps({"record_id": rid_mus, "ai_recommendation": "INCLUDE", "ai_reason_code": "IC-P", "ai_stream": "domain", "ai_quote_verbatim": "evidence-grounded museum QA benchmark"}),
                json.dumps({"record_id": rid_noabs, "ai_recommendation": "EXCLUDE", "ai_reason_code": "EC-O", "ai_stream": "none", "ai_quote_verbatim": "fake"}),
                json.dumps({"record_id": rid_mesh, "ai_recommendation": "EXCLUDE", "ai_reason_code": "EC-O", "ai_stream": "none", "ai_quote_verbatim": "NON_EXISTENT_HALLUCINATED_QUOTE"}),
            ]) + "\n", encoding="utf-8")

            sc_script = ADAPTERS_DIR / "screening_adapter.py"
            st_res = run_py(sc_script, "stage-ai", "--run-tag", "v1", "--proposals-jsonl", str(props),
                            "--batch-size", "2", "--db", str(db), "--audit-log", str(log))
            self.assertEqual(st_res.returncode, 0, msg=st_res.stderr)

            with closing(sqlite3.connect(db)) as conn:
                conn.row_factory = sqlite3.Row
                s_rows = {r["record_id"]: dict(r) for r in conn.execute("SELECT * FROM screening_v1 WHERE run_tag='v1'")}
            self.assertEqual(s_rows[rid_noabs]["ai_recommendation"], "UNSURE")  # Forced UNSURE on blank abstract!
            self.assertEqual(s_rows[rid_alce]["ai_recommendation"], "INCLUDE")
            self.assertEqual(s_rows[rid_alce]["ai_stream"], "method")
            self.assertEqual(s_rows[rid_mesh]["ai_recommendation"], "INVALID")  # Hallucinated quote rejected!
            self.assertIsNone(s_rows[rid_alce]["human_decision"])  # Strict AI vs human separation!

            # Incomplete human CSV must fail --export-v1 (unread records NEVER auto-excluded)
            partial_human = tmp / "human_partial.csv"
            partial_human.write_text(f"record_id,human_decision,human_reason_code\n{rid_mus},INCLUDE,IC-P\n", encoding="utf-8")
            p_res = run_py(sc_script, "record-human", "--run-tag", "v1", "--human-csv", str(partial_human),
                           "--export-v1", str(tmp / "02.csv"), "--db", str(db), "--audit-log", str(log))
            self.assertEqual(p_res.returncode, 1)

            # Complete human decisions for all 6 unique records
            full_human = tmp / "human_full.csv"
            full_human.write_text("\n".join([
                "record_id,human_decision,human_reason_code",
                f"{rid_mus},INCLUDE,IC-P",
                f"{rid_alce},INCLUDE,IC-I",
                f"{rid_noabs},UNSURE,MISSING_ABSTRACT",
                f"{rid_c1},INCLUDE,IC-P",
                f"{rid_c2},EXCLUDE,EC-D",
                f"{rid_mesh},EXCLUDE,EC-O",
            ]) + "\n", encoding="utf-8")
            f_res = run_py(sc_script, "record-human", "--run-tag", "v1", "--human-csv", str(full_human),
                           "--export-v1", str(tmp / "02_after_screening_v1.csv"), "--db", str(db), "--audit-log", str(log))
            self.assertEqual(f_res.returncode, 0, msg=f_res.stderr)

            # ISS-02: Sample 20% crosscheck across BOTH INCLUDE/UNSURE and EXCLUDE
            cc_csv = tmp / "crosscheck_v1.csv"
            smp = run_py(sc_script, "sample-crosscheck", "--run-tag", "v1", "--seed", "42", "-o", str(cc_csv), "--db", str(db))
            self.assertEqual(smp.returncode, 0, msg=smp.stderr)
            smp_meta = json.loads(smp.stdout)
            self.assertGreaterEqual(smp_meta["sampled_include_or_unsure"], 1)
            self.assertGreaterEqual(smp_meta["sampled_exclude"], 1)

            # Verify eval-crosscheck rejects an EXCLUDE-only sample (ISS-02 regression check!)
            bad_cc = tmp / "bad_exclude_only.csv"
            bad_cc.write_text(
                "record_id,crosscheck_decision,crosscheck_reason_code\n"
                f"{rid_c2},EXCLUDE,EC-D\n{rid_mesh},EXCLUDE,EC-O\n",
                encoding="utf-8",
            )
            bad_ev = run_py(sc_script, "eval-crosscheck", "--run-tag", "v1", "--crosscheck-csv", str(bad_cc),
                            "--metrics-out", str(tmp / "bad_m.json"), "--db", str(db), "--audit-log", str(log))
            self.assertEqual(bad_ev.returncode, 1)
            self.assertIn("FAIL_ISS02_EXCLUDE_ONLY_SAMPLE", bad_ev.stderr)

            # Fill valid blinded crosscheck and verify Cohen's kappa == 1.0 & solo disclosure
            with cc_csv.open(encoding="utf-8", newline="") as fh:
                blinded_rows = list(csv.DictReader(fh))
            ans_map = {rid_mus: ("INCLUDE", "IC-P"), rid_alce: ("INCLUDE", "IC-I"), rid_noabs: ("UNSURE", "MISSING_ABSTRACT"),
                       rid_c1: ("INCLUDE", "IC-P"), rid_c2: ("EXCLUDE", "EC-D"), rid_mesh: ("EXCLUDE", "EC-O")}
            for br in blinded_rows:
                self.assertEqual(br["crosscheck_decision"], "")  # Blinded!
                br["crosscheck_decision"], br["crosscheck_reason_code"] = ans_map[br["record_id"]]
            with cc_csv.open("w", encoding="utf-8", newline="") as fh:
                w = csv.DictWriter(fh, fieldnames=list(blinded_rows[0].keys()), lineterminator="\n")
                w.writeheader()
                w.writerows(blinded_rows)
            ok_ev = run_py(sc_script, "eval-crosscheck", "--run-tag", "v1", "--crosscheck-csv", str(cc_csv),
                           "--metrics-out", str(tmp / "cc_metrics.json"), "--db", str(db), "--audit-log", str(log))
            self.assertEqual(ok_ev.returncode, 0, msg=ok_ev.stderr)
            cc_metrics = json.loads((tmp / "cc_metrics.json").read_text(encoding="utf-8"))
            self.assertEqual(cc_metrics["independent_human_review"], "NOT_MET (solo researcher)")
            self.assertEqual(cc_metrics["cohens_kappa_binary_pass_vs_exclude"], 1.0)

            # PRISMA adapter must fail closed BEFORE V2 outcomes exist
            pr_script = ADAPTERS_DIR / "prisma_ledger_adapter.py"
            pr_fail = run_py(pr_script, "--db", str(db), "--counts-out", str(tmp / "p.json"),
                             "--diagram-out", str(tmp / "p.mmd"), "--search-table-out", str(tmp / "s.md"), "--audit-log", str(log))
            self.assertEqual(pr_fail.returncode, 1)

            # Populate V2 outcomes for all 4 V1 INCLUDE/UNSURE records and verify PRISMA exits 0 via EXT-01 prisma_flow.py!
            with closing(sqlite3.connect(db)) as conn:
                conn.executemany(
                    """INSERT INTO fulltext_v2
                       (record_id, oa_status, retrieval_attempts_json, version_read, v2_human_decision, v2_reason_code, near_rq, counter_evidence_candidate)
                       VALUES (?, ?, '["unpaywall"]', 'published', ?, ?, ?, 0)""",
                    [
                        (rid_mus, "retrieved_oa", "INCLUDE", "IC-P", "P,I,O"),
                        (rid_alce, "retrieved_oa", "INCLUDE", "IC-I", "I,C,O"),
                        (rid_noabs, "EC-A", None, "EC-A", None),
                        (rid_c1, "retrieved_oa", "EXCLUDE", "IC-T", None),
                    ],
                )
                conn.commit()
            pr_ok = run_py(pr_script, "--db", str(db), "--counts-out", str(tmp / "prisma_counts.json"),
                           "--diagram-out", str(tmp / "prisma.mmd"), "--search-table-out", str(tmp / "search-strategy.md"),
                           "--audit-log", str(log))
            self.assertEqual(pr_ok.returncode, 0, msg=pr_ok.stderr + pr_ok.stdout)
            self.assertEqual(json.loads(pr_ok.stdout)["studies_included"], 2)
            self.assertTrue((tmp / "prisma.mmd").exists())

            # Verify RBL-2 Gates P1..P5 fail on <12 rows and pass when 12 valid rows exist
            vg_script = ADAPTERS_DIR / "verify_gate_runner.py"
            ev_fail = run_py(vg_script, "--db", str(db), "--audit-log", str(log), "--check-evidence-db")
            self.assertEqual(ev_fail.returncode, 1)
            with closing(sqlite3.connect(db)) as conn:
                for idx in range(1, 13):
                    rid = f"REVID{idx:02d}"
                    conn.execute(
                        """INSERT INTO records VALUES
                           (?, 'RUN-OA-01', 'OpenAlex', 'main', ?, 'Auth', '2025', 'V', ?, 'abs', '', 'q', '2026-12-06', '', ?, ?, 'UNIQUE', ?, NULL)""",
                        (rid, f"Paper {idx}", f"10.1000/e{idx}", f"10.1000/e{idx}", f"paper {idx}", rid),
                    )
                    conn.execute(
                        """INSERT INTO evidence_rows VALUES
                           (?, ?, 'Gemini-2.5-Flash + BM25', 'MuseumQA', 'EM, Citation-F1', 'Vanilla RAG', 'F1=78.4%',
                            'https://github.com/example/repo', 'Small test split', 'P,I,O', 1, 1, 1, 1, 'High', '["p.4"]', 'verified')""",
                        (rid, f"Author2025_{idx}"),
                    )
                conn.commit()
            ev_ok = run_py(vg_script, "--db", str(db), "--audit-log", str(log), "--check-evidence-db")
            self.assertEqual(ev_ok.returncode, 0, msg=ev_ok.stderr + ev_ok.stdout)


if __name__ == "__main__":
    unittest.main(verbosity=2)
