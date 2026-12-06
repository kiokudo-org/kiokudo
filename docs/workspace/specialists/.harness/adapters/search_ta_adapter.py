#!/usr/bin/env python3
"""Title/Abstract multi-source scholarly search adapter (fixes ISS-01).

Enforces Title/Abstract field scope across OpenAlex (`filter=title_and_abstract.search:...`),
ACL Anthology (`.bib` / `.bib.gz` streaming Title+Abstract Boolean filter), Crossref API
(with deterministic Title+Abstract Boolean verification), Semantic Scholar (`S2_API_KEY` env),
and arXiv (`ti:` / `abs:` Boolean field translation). Rejects OpenAlex full-text `?search=` and arXiv `all:`.
"""
from __future__ import annotations

import argparse
from datetime import date
import gzip
import json
import os
from pathlib import Path
import re
import sys
import time
from typing import Callable, Iterator
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import (  # noqa: E402
    DEFAULT_AUDIT_LOG,
    DEFAULT_DB_PATH,
    append_audit,
    atomic_write_json,
    connect_ledger,
    sha256_file,
)

UA = "museum-platform-slr-harness/1.0 (Title/Abstract Reproducible Adapter)"
ALLOWED_SOURCES = ("openalex_ta", "acl_anthology_bib", "crossref", "semanticscholar", "arxiv_ta")
MAX_RETRIES = 4


def _norm_alnum(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (text or "").lower()).strip()


def compile_ta_boolean(expr: str) -> Callable[[str], bool]:
    """Compile a Boolean Title/Abstract query (AND/OR/NOT/ANDNOT, parentheses, quotes) into a predicate."""
    cleaned = re.sub(r"\b(?:ti|abs)\s*:", "", (expr or "").strip(), flags=re.I)
    tokens = re.findall(r'\(|\)|\bANDNOT\b|\bAND\b|\bOR\b|\bNOT\b|"[^"]+"|[^\s()"]+', cleaned, flags=re.I)
    if not tokens:
        raise ValueError("Boolean query contains zero searchable tokens.")
    pos = 0

    def parse_or() -> Callable[[str], bool]:
        nonlocal pos
        node = parse_and()
        while pos < len(tokens) and tokens[pos].upper() == "OR":
            pos += 1
            rhs = parse_and()
            lhs = node
            node = lambda h, a=lhs, b=rhs: a(h) or b(h)  # noqa: E731
        return node

    def parse_and() -> Callable[[str], bool]:
        nonlocal pos
        node = parse_not()
        while pos < len(tokens) and tokens[pos] != ")" and tokens[pos].upper() != "OR":
            up = tokens[pos].upper()
            if up == "ANDNOT":
                pos += 1
                rhs = parse_not()
                lhs = node
                node = lambda h, a=lhs, b=rhs: a(h) and not b(h)  # noqa: E731
            else:
                if up == "AND":
                    pos += 1
                rhs = parse_not()
                lhs = node
                node = lambda h, a=lhs, b=rhs: a(h) and b(h)  # noqa: E731
        return node

    def parse_not() -> Callable[[str], bool]:
        nonlocal pos
        if pos < len(tokens) and tokens[pos].upper() in ("NOT", "ANDNOT"):
            pos += 1
            child = parse_not()
            return lambda h, fn=child: not fn(h)
        return parse_atom()

    def parse_atom() -> Callable[[str], bool]:
        nonlocal pos
        if pos >= len(tokens):
            raise ValueError(f"Unexpected end of Boolean query: {expr!r}")
        tok = tokens[pos]
        if tok == ")" or tok.upper() in ("AND", "OR", "ANDNOT"):
            raise ValueError(f"Unexpected token {tok!r} at position {pos} in Boolean query: {expr!r}")
        pos += 1
        if tok == "(":
            if pos < len(tokens) and tokens[pos] == ")":
                raise ValueError(f"Empty parentheses in Boolean query: {expr!r}")
            node = parse_or()
            if pos >= len(tokens) or tokens[pos] != ")":
                raise ValueError(f"Unclosed '(' in Boolean query: {expr!r}")
            pos += 1
            return node
        normed = _norm_alnum(tok.strip('"'))
        if not normed:
            raise ValueError(f"Empty search term {tok!r} in Boolean query: {expr!r}")
        needle = f" {normed} "
        return lambda h, nd=needle: nd in h

    pred = parse_or()
    if pos != len(tokens):
        raise ValueError(f"Unconsumed trailing token {tokens[pos]!r} in Boolean query: {expr!r}")
    return lambda raw_text: pred(f" {_norm_alnum(raw_text)} ")


def _has_boolean_syntax(query: str) -> bool:
    tokens = re.findall(r'\(|\)|\bANDNOT\b|\bAND\b|\bOR\b|\bNOT\b|"[^"]+"|[^\s()"]+', query or "", flags=re.I)
    return any(t in ("(", ")") or t.upper() in ("AND", "OR", "NOT", "ANDNOT") for t in tokens)


def _translate_s2_boolean(query: str) -> str:
    """Translate standard Boolean query (AND/OR/NOT/ANDNOT, parens, quotes) to S2 /paper/search/bulk syntax."""
    tokens = re.findall(r'\(|\)|\bANDNOT\b|\bAND\b|\bOR\b|\bNOT\b|"[^"]+"|[^\s()"]+', query, flags=re.I)
    out: list[str] = []
    prev_term = False
    for tok in tokens:
        up = tok.upper()
        if tok == "(":
            if prev_term:
                out.append("+")
            out.append("(")
            prev_term = False
        elif tok == ")":
            out.append(")")
            prev_term = True
        elif up == "AND":
            out.append("+")
            prev_term = False
        elif up == "OR":
            out.append("|")
            prev_term = False
        elif up in ("NOT", "ANDNOT"):
            if up == "ANDNOT" and prev_term:
                out.append("+")
            out.append("-")
            prev_term = False
        else:
            if prev_term:
                out.append("+")
            term = tok if (tok.startswith('"') and tok.endswith('"')) else (f'"{tok}"' if "-" in tok else tok)
            out.append(term)
            prev_term = True
    return " ".join(out)


def _translate_arxiv_ta(query: str) -> str:
    if re.search(r"\b(ti|abs)\s*:", query, flags=re.I):
        return query
    tokens = re.findall(r'\(|\)|\bANDNOT\b|\bAND\b|\bOR\b|\bNOT\b|"[^"]+"|[^\s()"]+', query, flags=re.I)
    if not any(t.upper() in ("AND", "OR", "NOT", "ANDNOT") or t in ("(", ")") for t in tokens):
        q_clean = query.strip().strip('"')
        return f'(ti:"{q_clean}" OR abs:"{q_clean}")'
    out: list[str] = []
    prev_term = False
    for tok in tokens:
        up = tok.upper()
        if tok == "(":
            if prev_term:
                out.append("AND")
            out.append("(")
            prev_term = False
        elif tok == ")":
            out.append(")")
            prev_term = True
        elif up in ("AND", "OR"):
            out.append(up)
            prev_term = False
        elif up in ("NOT", "ANDNOT"):
            out.append("ANDNOT")
            prev_term = False
        else:
            if prev_term:
                out.append("AND")
            term = tok if (tok.startswith('"') and tok.endswith('"')) else (f'"{tok}"' if "-" in tok else tok)
            out.append(f"(ti:{term} OR abs:{term})")
            prev_term = True
    return " ".join(out)


def _strip_boolean_for_bm25(query: str) -> str:
    # shortcut: Crossref /works lacks Boolean AND; cap BM25 seed terms at 18 to avoid generic stopword dilution in top-400 pool
    phrases = re.findall(r'"([^"]+)"', query)
    bare = [
        w for w in re.findall(r"[A-Za-z0-9-]+", re.sub(r'"[^"]+"', " ", query))
        if w.upper() not in ("AND", "OR", "NOT", "ANDNOT", "TI", "ABS") and len(w) >= 3
    ]
    seen: list[str] = []
    for item in phrases + bare:
        low = item.lower().strip()
        if low and low not in seen:
            seen.append(low)
    return " ".join(seen[:18])


def validate_ta_guard(source: str, query: str) -> None:
    q = (query or "").strip()
    if not q:
        raise ValueError(f"[{source}] Empty query string is prohibited.")
    if "search=" in q.lower() and "title_and_abstract.search" not in q.lower():
        raise ValueError(f"[{source}] Raw full-text '?search=' is prohibited (ISS-01). Use Title/Abstract query terms.")
    if source == "arxiv_ta" and re.search(r"\ball\s*:", q, flags=re.I):
        raise ValueError("[arxiv_ta] 'all:' field prefix is prohibited (ISS-01). Use ti:/abs: or plain query wrapped by adapter.")


def build_request_plan(
    source: str,
    query: str,
    from_date: str,
    to_date: str,
    max_results: int,
    acl_bib: Path | None = None,
) -> dict:
    validate_ta_guard(source, query)
    from_year = from_date[:4]
    to_year = to_date[:4]
    if source == "openalex_ta":
        flt = f"title_and_abstract.search:{query},from_publication_date:{from_date},to_publication_date:{to_date}"
        params: dict[str, object] = {"filter": flt, "per-page": min(max_results, 200)}
        if os.environ.get("OPENALEX_MAILTO"):
            params["mailto"] = os.environ["OPENALEX_MAILTO"]
        url = f"https://api.openalex.org/works?{urllib.parse.urlencode(params)}"
        return {"source": source, "field_scope": "title_abstract", "url": url, "headers": {}, "query_verbatim": flt}
    if source == "arxiv_ta":
        q_expr = _translate_arxiv_ta(query)
        params = {"search_query": q_expr, "start": 0, "max_results": min(max_results, 200), "sortBy": "relevance"}
        url = f"https://export.arxiv.org/api/query?{urllib.parse.urlencode(params)}"
        return {"source": source, "field_scope": "title_abstract", "url": url, "headers": {}, "query_verbatim": q_expr}
    if source == "crossref":
        bm25_q = _strip_boolean_for_bm25(query)
        params = {"query": bm25_q, "filter": f"from-pub-date:{from_date},until-pub-date:{to_date}", "rows": min(max_results, 100)}
        if os.environ.get("CROSSREF_MAILTO"):
            params["mailto"] = os.environ["CROSSREF_MAILTO"]
        url = f"https://api.crossref.org/works?{urllib.parse.urlencode(params)}"
        verbatim = json.dumps({"boolean_ta_filter": query, "crossref_params": params}, sort_keys=True)
        return {"source": source, "field_scope": "title_abstract", "url": url, "headers": {}, "query_verbatim": verbatim}
    if source == "semanticscholar":
        fields = "title,abstract,year,authors,venue,externalIds,url,openAccessPdf"
        use_bulk = _has_boolean_syntax(query)
        if use_bulk:
            s2_q = _translate_s2_boolean(query)
            params = {"query": s2_q, "year": f"{from_year}-{to_year}", "fields": fields}
            url = f"https://api.semanticscholar.org/graph/v1/paper/search/bulk?{urllib.parse.urlencode(params)}"
        else:
            s2_q = re.sub(r"\s+", " ", query.strip())
            params = {"query": s2_q, "year": f"{from_year}-{to_year}", "limit": min(max_results, 100), "fields": fields}
            url = f"https://api.semanticscholar.org/graph/v1/paper/search?{urllib.parse.urlencode(params)}"
        has_key = bool(os.environ.get("S2_API_KEY"))
        verbatim = json.dumps({"boolean_ta_filter": query, "s2_mode": "bulk_boolean" if use_bulk else "short_subquery", "s2_params": params}, sort_keys=True)
        return {"source": source, "field_scope": "title_abstract", "url": url, "s2_mode": "bulk_boolean" if use_bulk else "short_subquery", "s2_api_key_present": has_key, "query_verbatim": verbatim}
    if source == "acl_anthology_bib":
        bib_ref = str(acl_bib) if acl_bib is not None else None
        return {"source": source, "field_scope": "title_abstract_bib", "acl_bib": bib_ref, "query_verbatim": f"ACL_BIB_TA({query}) [{from_year}..{to_year}]"}
    raise ValueError(f"Unsupported source: {source}")


def _http_get_bytes(url: str, extra_headers: dict[str, str] | None = None) -> bytes:
    headers = {"User-Agent": UA, "Accept": "*/*"}
    if extra_headers:
        headers.update(extra_headers)
    for attempt in range(MAX_RETRIES):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=60) as resp:
                return resp.read()
        except urllib.error.HTTPError as exc:
            if exc.code in (429, 500, 502, 503, 504) and attempt < MAX_RETRIES - 1:
                time.sleep(2 ** (attempt + 1))
                continue
            raise RuntimeError(f"HTTP {exc.code} on {url.split('?')[0]}") from exc
        except Exception as exc:
            if attempt < MAX_RETRIES - 1:
                time.sleep(2 ** attempt)
                continue
            raise RuntimeError(f"{type(exc).__name__}: {exc}") from exc
    raise RuntimeError("Exhausted retries")


def _inverted_to_text(inv: dict | None) -> str:
    if not inv:
        return ""
    pos = {i: word for word, idxs in inv.items() for i in idxs}
    return " ".join(pos[i] for i in sorted(pos))


def _clean_bib_latex(val: str) -> str:
    s = re.sub(r"\\href\s*\{[^{}]*\}\s*\{([^{}]*)\}", r"\1", val)
    s = (
        s.replace(r"\&", "&").replace(r"\%", "%").replace(r"\_", "_")
        .replace(r"\$", "$").replace(r"\#", "#").replace(r"\~", "~")
        .replace(r"\textasciitilde", "~").replace(r"\textbackslash", "\\")
        .replace("---", " — ").replace("--", "-")
    )
    s = re.sub(r"\\['\"`^~=.uvHtcdbkr]\s*\{([A-Za-z])\}", r"\1", s)
    s = re.sub(r"\\['\"`^~=.](?=[A-Za-z])", "", s)
    s = re.sub(r"\\([oOlL])\b", r"\1", s)
    s = re.sub(r"\\ss\b", "ss", s)
    for _ in range(4):
        s_new = re.sub(
            r"\\(?:textbf|textit|emph|textsc|texttt|textrm|textsf|underline|mbox|hbox|url|ensuremath)\s*\{([^{}]*)\}",
            r"\1",
            s,
        )
        if s_new == s:
            break
        s = s_new
    s = re.sub(r"\\xspace\b", "", s)
    s = re.sub(r"\\[A-Za-z]+\*?", " ", s)
    s = re.sub(r"(?<!\\)[{}]", "", s)
    return re.sub(r"\s+", " ", s).strip()


def _parse_single_bib_entry(raw: str) -> dict[str, str] | None:
    m = re.match(r"@(\w+)\s*[{(]\s*([^,\s]+)\s*,", raw)
    if not m or m.group(1).lower() in ("comment", "string", "preamble", "proceedings"):
        return None
    fields: dict[str, str] = {}
    i, n = m.end(), len(raw)
    while i < n:
        while i < n and raw[i] in " \t\r\n,":
            i += 1
        if i >= n or raw[i] in "})":
            break
        fm = re.match(r"([A-Za-z][\w:-]*)\s*=\s*", raw[i:])
        if not fm:
            break
        key = fm.group(1).lower()
        i += fm.end()
        parts: list[str] = []
        while i < n:
            while i < n and raw[i].isspace():
                i += 1
            if i >= n:
                break
            if raw[i] == "{":
                depth, j = 0, i
                while j < n:
                    if raw[j] == "{" and (j == i or raw[j - 1] != "\\"):
                        depth += 1
                    elif raw[j] == "}" and raw[j - 1] != "\\":
                        depth -= 1
                        if depth == 0:
                            break
                    j += 1
                parts.append(raw[i + 1 : j])
                i = j + 1
            elif raw[i] == '"':
                j, depth = i + 1, 0
                while j < n:
                    if raw[j] == "{" and raw[j - 1] != "\\":
                        depth += 1
                    elif raw[j] == "}" and raw[j - 1] != "\\" and depth > 0:
                        depth -= 1
                    elif raw[j] == '"' and raw[j - 1] != "\\" and depth == 0:
                        break
                    j += 1
                parts.append(raw[i + 1 : j])
                i = j + 1
            else:
                vm = re.match(r"[^,}\s#]+", raw[i:])
                if not vm:
                    break
                parts.append(vm.group(0))
                i += vm.end()
            hm = re.match(r"\s*#\s*", raw[i:])
            if hm:
                i += hm.end()
                continue
            break
        if key in ("title", "author", "year", "journal", "booktitle", "doi", "abstract", "url"):
            fields[key] = _clean_bib_latex("".join(parts))
        while i < n and raw[i] not in ",}":
            i += 1
        if i < n and raw[i] == ",":
            i += 1
    if not fields.get("title"):
        return None
    yr_m = re.search(r"\b(19\d\d|20\d\d)\b", fields.get("year", ""))
    return {
        "title": fields.get("title", ""),
        "authors": fields.get("author", ""),
        "year": yr_m.group(1) if yr_m else "",
        "journal": fields.get("journal") or fields.get("booktitle") or "ACL Anthology",
        "doi": fields.get("doi", ""),
        "abstract": fields.get("abstract", ""),
        "url": fields.get("url") or (f"https://doi.org/{fields['doi']}" if fields.get("doi") else ""),
    }


def _iter_bib_entries(acl_bib: Path) -> Iterator[dict[str, str]]:
    opener = (
        (lambda p: gzip.open(p, "rt", encoding="utf-8", errors="replace"))
        if acl_bib.suffix.lower() == ".gz"
        else (lambda p: p.open("r", encoding="utf-8", errors="replace"))
    )
    buf: list[str] = []
    with opener(acl_bib) as fh:
        for line in fh:
            if line.startswith("@"):
                if buf:
                    parsed = _parse_single_bib_entry("".join(buf))
                    if parsed:
                        yield parsed
                buf = [line]
            elif buf:
                buf.append(line)
        if buf:
            parsed = _parse_single_bib_entry("".join(buf))
            if parsed:
                yield parsed


def _filter_acl_bib(acl_bib: Path, query: str, from_year: int, to_year: int, max_results: int) -> tuple[int, list[dict]]:
    pred = compile_ta_boolean(query)
    matched: list[dict] = []
    total_matched = 0
    for rec in _iter_bib_entries(acl_bib):
        yr = int(rec["year"]) if rec.get("year", "").isdigit() else 0
        if not yr or not (from_year <= yr <= to_year):
            continue
        if not pred(f"{rec.get('title', '')} {rec.get('abstract', '')}"):
            continue
        total_matched += 1
        if len(matched) < max_results:
            matched.append({
                "database": "ACL Anthology",
                "title": rec["title"],
                "authors": rec["authors"],
                "year": rec["year"],
                "venue": rec["journal"],
                "doi": rec["doi"],
                "abstract": rec["abstract"],
                "url": rec["url"],
            })
    return total_matched, matched


def _execute_plan(plan: dict, query: str, from_date: str, to_date: str, max_results: int, acl_bib: Path | None) -> tuple[int, list[dict]]:
    src = plan["source"]
    from_year, to_year = int(from_date[:4]), int(to_date[:4])
    if src == "acl_anthology_bib":
        if not acl_bib or not acl_bib.exists():
            raise FileNotFoundError("Provide --acl-bib <path.bib|.bib.gz> for acl_anthology_bib execution")
        return _filter_acl_bib(acl_bib, query, from_year, to_year, max_results)

    if src == "openalex_ta":
        oa_headers = {"Authorization": f"Bearer {os.environ['OPENALEX_API_KEY']}"} if os.environ.get("OPENALEX_API_KEY") else {}
        flt = plan["query_verbatim"]
        total = 0
        rows: list[dict] = []
        page_num = 1
        while len(rows) < max_results:
            if page_num > 1:
                time.sleep(1.3)
            per_page = min(max(max_results, 1), 200)
            params: dict[str, object] = {"filter": flt, "per-page": per_page, "page": page_num}
            if os.environ.get("OPENALEX_MAILTO"):
                params["mailto"] = os.environ["OPENALEX_MAILTO"]
            raw = _http_get_bytes(f"https://api.openalex.org/works?{urllib.parse.urlencode(params)}", oa_headers)
            data = json.loads(raw.decode("utf-8", "replace"))
            if page_num == 1:
                total = int((data.get("meta") or {}).get("count", 0))
            batch = data.get("results") or []
            if not batch:
                break
            for w in batch:
                rows.append({
                    "database": "OpenAlex",
                    "title": w.get("display_name") or "",
                    "authors": "; ".join(a.get("author", {}).get("display_name", "") for a in (w.get("authorships") or [])[:20]),
                    "year": str(w.get("publication_year") or ""),
                    "venue": (((w.get("primary_location") or {}).get("source") or {}).get("display_name")) or "",
                    "doi": w.get("doi") or "",
                    "abstract": _inverted_to_text(w.get("abstract_inverted_index")),
                    "url": w.get("id") or "",
                })
                if len(rows) >= max_results:
                    break
            if page_num * per_page >= total or len(batch) < per_page:
                break
            page_num += 1
        return total, rows

    if src == "crossref":
        pred = compile_ta_boolean(query)
        bm25_q = _strip_boolean_for_bm25(query)
        rows = []
        pool_limit = min(max(max_results * 2, 200), 400)
        offset = 0
        while offset < pool_limit and len(rows) < max_results:
            params = {"query": bm25_q, "filter": f"from-pub-date:{from_date},until-pub-date:{to_date}", "rows": 100, "offset": offset}
            if os.environ.get("CROSSREF_MAILTO"):
                params["mailto"] = os.environ["CROSSREF_MAILTO"]
            raw = _http_get_bytes(f"https://api.crossref.org/works?{urllib.parse.urlencode(params)}")
            data = json.loads(raw.decode("utf-8", "replace")).get("message", {})
            items = data.get("items") or []
            if not items:
                break
            for w in items:
                title = (w.get("title") or [""])[0]
                abstract = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", w.get("abstract") or "")).strip()
                if not pred(f"{title} {abstract}"):
                    continue
                pts = (w.get("issued") or {}).get("date-parts") or [[None]]
                rows.append({
                    "database": "Crossref",
                    "title": title,
                    "authors": "; ".join(" ".join(filter(None, [a.get("given"), a.get("family")])) for a in (w.get("author") or [])[:20]),
                    "year": str(pts[0][0] or ""),
                    "venue": (w.get("container-title") or [""])[0],
                    "doi": w.get("DOI") or "",
                    "abstract": abstract,
                    "url": w.get("URL") or "",
                })
                if len(rows) >= max_results:
                    break
            if len(items) < 100:
                break
            offset += 100
        return len(rows), rows

    if src == "semanticscholar":
        pred = compile_ta_boolean(query)
        headers = {"x-api-key": os.environ["S2_API_KEY"]} if os.environ.get("S2_API_KEY") else {}
        fields = "title,abstract,year,authors,venue,externalIds,url,openAccessPdf"
        use_bulk = plan.get("s2_mode") == "bulk_boolean"
        rows = []
        total_reported = 0
        if use_bulk:
            token: str | None = None
            page_idx = 0
            s2_q = _translate_s2_boolean(query)
            while len(rows) < max_results:
                if page_idx > 0:
                    time.sleep(1.1)
                params: dict[str, object] = {"query": s2_q, "year": f"{from_year}-{to_year}", "fields": fields}
                if token:
                    params["token"] = token
                raw = _http_get_bytes(f"https://api.semanticscholar.org/graph/v1/paper/search/bulk?{urllib.parse.urlencode(params)}", headers)
                data = json.loads(raw.decode("utf-8", "replace"))
                if page_idx == 0:
                    total_reported = int(data.get("total", 0))
                batch = data.get("data") or []
                if not batch:
                    break
                for w in batch:
                    title = w.get("title") or ""
                    abstract = w.get("abstract") or ""
                    if not pred(f"{title} {abstract}"):
                        continue
                    ext = w.get("externalIds") or {}
                    rows.append({
                        "database": "Semantic Scholar",
                        "title": title,
                        "authors": "; ".join(a.get("name", "") for a in (w.get("authors") or [])[:20]),
                        "year": str(w.get("year") or ""),
                        "venue": w.get("venue") or "",
                        "doi": ext.get("DOI") or "",
                        "abstract": abstract,
                        "url": w.get("url") or "",
                    })
                    if len(rows) >= max_results:
                        break
                token = data.get("token")
                if not token:
                    break
                page_idx += 1
        else:
            offset = 0
            s2_q = re.sub(r"\s+", " ", query.strip())
            while offset < 1000 and len(rows) < max_results:
                if offset > 0:
                    time.sleep(1.1)
                batch_lim = min(max(max_results - len(rows), 50), 100)
                params = {"query": s2_q, "year": f"{from_year}-{to_year}", "limit": batch_lim, "offset": offset, "fields": fields}
                raw = _http_get_bytes(f"https://api.semanticscholar.org/graph/v1/paper/search?{urllib.parse.urlencode(params)}", headers)
                data = json.loads(raw.decode("utf-8", "replace"))
                if offset == 0:
                    total_reported = int(data.get("total", 0))
                batch = data.get("data") or []
                if not batch:
                    break
                for w in batch:
                    title = w.get("title") or ""
                    abstract = w.get("abstract") or ""
                    if not pred(f"{title} {abstract}"):
                        continue
                    ext = w.get("externalIds") or {}
                    rows.append({
                        "database": "Semantic Scholar",
                        "title": title,
                        "authors": "; ".join(a.get("name", "") for a in (w.get("authors") or [])[:20]),
                        "year": str(w.get("year") or ""),
                        "venue": w.get("venue") or "",
                        "doi": ext.get("DOI") or "",
                        "abstract": abstract,
                        "url": w.get("url") or "",
                    })
                    if len(rows) >= max_results:
                        break
                offset += len(batch)
                if offset >= total_reported or len(batch) < batch_lim:
                    break
        return total_reported or len(rows), rows[:max_results]

    ns = {"a": "http://www.w3.org/2005/Atom", "arxiv": "http://arxiv.org/schemas/atom", "os": "http://a9.com/-/spec/opensearch/1.1/"}
    pred = compile_ta_boolean(query)
    q_expr = plan["query_verbatim"]
    start = 0
    total_reported = 0
    rows = []
    while len(rows) < max_results:
        if start > 0:
            time.sleep(3.1)
        batch_sz = min(max(max_results * 2, 50), 200)
        url = f"https://export.arxiv.org/api/query?{urllib.parse.urlencode({'search_query': q_expr, 'start': start, 'max_results': batch_sz, 'sortBy': 'relevance'})}"
        raw = _http_get_bytes(url)
        root = ET.fromstring(raw)
        if start == 0:
            total_txt = root.findtext("os:totalResults", "0", ns)
            total_reported = int(total_txt or 0)
        entries = root.findall("a:entry", ns)
        if not entries:
            break
        for e in entries:
            pub = e.findtext("a:published", "", ns)
            yr = int(pub[:4]) if pub[:4].isdigit() else 0
            if yr and not (from_year <= yr <= to_year):
                continue
            title = re.sub(r"\s+", " ", e.findtext("a:title", "", ns)).strip()
            abstract = re.sub(r"\s+", " ", e.findtext("a:summary", "", ns)).strip()
            if not pred(f"{title} {abstract}"):
                continue
            rows.append({
                "database": "arXiv",
                "title": title,
                "authors": "; ".join(a.findtext("a:name", "", ns) for a in e.findall("a:author", ns)[:20]),
                "year": str(yr or ""),
                "venue": e.findtext("arxiv:journal_ref", "", ns) or "arXiv",
                "doi": e.findtext("arxiv:doi", "", ns) or "",
                "abstract": abstract,
                "url": e.findtext("a:id", "", ns) or "",
            })
            if len(rows) >= max_results:
                break
        start += len(entries)
        if start >= total_reported or len(entries) < batch_sz:
            break
    return total_reported, rows[:max_results]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--query", required=True, help="Title/Abstract search expression (rejects ?search= and all:)")
    ap.add_argument("--sources", default="openalex_ta,acl_anthology_bib,crossref,semanticscholar", help="Comma-separated sources")
    ap.add_argument("--from-date", default="2016-01-01")
    ap.add_argument("--to-date", default=date.today().isoformat())
    ap.add_argument("--max-results", type=int, default=100)
    ap.add_argument("--acl-bib", type=Path, help="Local ACL Anthology .bib or .bib.gz export path")
    ap.add_argument("--protocol-version", default="draft-v0.2-unlocked")
    ap.add_argument("--run-prefix", default="RUN")
    ap.add_argument("--outdir", type=Path, help="Output directory for raw exports (required when --execute is set)")
    ap.add_argument("--db", type=Path, default=DEFAULT_DB_PATH)
    ap.add_argument("--audit-log", type=Path, default=DEFAULT_AUDIT_LOG)
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", default=True, help="Validate Title/Abstract query plans without HTTP calls (default)")
    mode.add_argument("--calibrate", action="store_true", help="Read-only Stage 1 hit-count check without writing to slr_ledger.sqlite")
    mode.add_argument("--execute", action="store_true", help="Execute queries, save raw exports, and record search_runs in SQLite")
    args = ap.parse_args()

    sources = [s.strip() for s in args.sources.split(",") if s.strip()]
    for s in sources:
        if s not in ALLOWED_SOURCES:
            ap.error(f"Unknown source '{s}'. Allowed: {', '.join(ALLOWED_SOURCES)}")
    try:
        plans = [build_request_plan(s, args.query, args.from_date, args.to_date, args.max_results, args.acl_bib) for s in sources]
    except ValueError as exc:
        print(f"REJECTED_QUERY_SCOPE: {exc}", file=sys.stderr)
        return 2

    if args.calibrate:
        cal_runs = []
        for plan in plans:
            src = plan["source"]
            if src == "semanticscholar" and not os.environ.get("S2_API_KEY"):
                cal_runs.append({"source": src, "status": "SKIPPED_NO_S2_API_KEY", "reported_hits": None, "sampled_hits": 0})
                continue
            reported, rows = _execute_plan(plan, args.query, args.from_date, args.to_date, args.max_results, args.acl_bib)
            cal_runs.append({"source": src, "status": "OK", "reported_hits": reported, "sampled_hits": len(rows)})
        print(json.dumps({"mode": "calibrate_readonly", "from_date": args.from_date, "to_date": args.to_date, "runs": cal_runs}, indent=2))
        return 0

    if not args.execute:
        print(json.dumps({"mode": "dry_run", "from_date": args.from_date, "to_date": args.to_date, "plans": plans}, indent=2))
        return 0

    if not args.outdir:
        ap.error("--outdir is required with --execute")
    if "semanticscholar" in sources and not os.environ.get("S2_API_KEY"):
        print("MISSING_S2_API_KEY: Set S2_API_KEY before --execute with semanticscholar (or omit semanticscholar per APP-03).", file=sys.stderr)
        return 2
    args.outdir.mkdir(parents=True, exist_ok=True)
    today = date.today().isoformat()
    summary = []
    with connect_ledger(args.db) as conn:
        for idx, plan in enumerate(plans, 1):
            src = plan["source"]
            reported, rows = _execute_plan(plan, args.query, args.from_date, args.to_date, args.max_results, args.acl_bib)
            run_id = f"{args.run_prefix}-{src}-{today}-{idx:02d}"
            out_file = args.outdir / f"{run_id}.json"
            if out_file.exists():
                raise FileExistsError(f"Immutable raw export already exists: {out_file}")
            payload = {
                "run_id": run_id,
                "source": src,
                "query_verbatim": plan["query_verbatim"],
                "field_scope": plan["field_scope"],
                "date_filter": f"{args.from_date}..{args.to_date}",
                "retrieved_date": today,
                "reported_hits": reported,
                "exported_hits": len(rows),
                "records": rows,
            }
            atomic_write_json(out_file, payload)
            digest = sha256_file(out_file)
            conn.execute(
                """INSERT INTO search_runs
                   (run_id, database, query_verbatim, field_scope, date_filter, retrieved_date,
                    reported_hits, exported_hits, raw_file_path, raw_sha256, protocol_version, status)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed')""",
                (run_id, rows[0]["database"] if rows else src, plan["query_verbatim"], plan["field_scope"],
                 f"{args.from_date}..{args.to_date}", today, reported, len(rows), str(out_file), digest, args.protocol_version),
            )
            summary.append({"run_id": run_id, "source": src, "reported_hits": reported, "exported_hits": len(rows), "raw_sha256": digest})
        conn.commit()
    append_audit("search_runs_logged", "stage_02_literature_search", "PASS", f"Logged {len(summary)} T/A search runs", gate_id="QG-02", evidence_path=str(args.outdir), log_path=args.audit_log)
    print(json.dumps({"mode": "executed", "runs": summary}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
