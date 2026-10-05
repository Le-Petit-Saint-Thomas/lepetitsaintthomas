"""Read-only invoice evaluation with explicit denominators. No inference, conversion or external calls.

Accepts the archived round-two candidate/answer schema or canonical {documents:[...]}.
References are immutable inputs. Unadjudicated/incomplete references NEVER qualify a write path.
"""
from __future__ import annotations

import argparse
from collections import Counter
from datetime import date
from decimal import Decimal, InvalidOperation
import json
from pathlib import Path
import re
import unicodedata

FIELDS = ("quantity", "unit_price", "line_total")


def numeric(value):
    if value is None or isinstance(value, bool):
        return None
    try:
        result = Decimal(re.sub(r"\s", "", str(value)).replace(",", "."))
        return result if result.is_finite() else None
    except InvalidOperation:
        return None


def iso_date(value):
    if not isinstance(value, str):
        return None
    iso = re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})", value)
    local = re.fullmatch(r"(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})", value)
    try:
        if iso:
            y, m, d = map(int, iso.groups())
        elif local:
            d, m, y = map(int, local.groups())
            if len(local[3]) == 2:
                y += 2000  # Archived 20xx references only; new canonical labels must use ISO.
        else:
            return None
        return date(y, m, d).isoformat()
    except ValueError:
        return None


def norm(text):
    text = unicodedata.normalize("NFKD", str(text or ""))
    return " ".join(re.findall(r"[a-z0-9]+", "".join(c for c in text.lower() if not unicodedata.combining(c))))


def field_metric(want, got, convert=numeric):
    expected = convert(want)
    if expected is None:
        return Counter(unlabelled=1)
    actual = convert(got)
    correct = actual is not None and (abs(actual - expected) <= Decimal("0.011") if isinstance(expected, Decimal) else actual == expected)
    return Counter(checked=1, correct=int(correct), wrong=int(not correct), missing_prediction=int(actual is None))


def align(reference, predictions):
    """One-to-one, field-value-blind alignment. Ambiguous text ties abstain, never disappear.

    Source row IDs are authoritative alignment; text overlap is diagnostic only.
    No quantity/price value may influence which row is matched to the reference.
    """
    pairs, used_ref, used_pred = [], set(), set()
    ambiguous = set()
    candidates = []
    for p, pred in enumerate(predictions):
        for r, ref in enumerate(reference):
            if pred.get("source_row_id") and ref.get("source_row_id"):
                score = 10000 if pred["source_row_id"] == ref["source_row_id"] else 0
                basis = "source"
            else:
                a, b = set(norm(pred.get("desc")).split()), set(norm(ref.get("desc")).split())
                overlap = len(a & b)
                score = 100 + overlap if overlap >= 2 or (a and a == b) else 0
                basis = "text_heuristic"
            if score:
                candidates.append((score, p, r, basis))
    for score in sorted({x[0] for x in candidates}, reverse=True):
        tier = [(p, r, basis) for s, p, r, basis in candidates if s == score and p not in used_pred and r not in used_ref and p not in ambiguous]
        p_count = Counter(p for p, _, _ in tier)
        r_count = Counter(r for _, r, _ in tier)
        for p, r, basis in sorted(tier):
            if p_count[p] != 1 or r_count[r] != 1:
                ambiguous.add(p)
                continue
            pairs.append((r, p, basis)); used_ref.add(r); used_pred.add(p)
    return pairs, sorted(set(range(len(reference))) - used_ref), sorted(set(range(len(predictions))) - used_pred), sorted(ambiguous)


def adapt_run(raw):
    if "documents" in raw:
        return raw["documents"]
    result = []
    for record in raw["results"]:
        if not record.get("call", {}).get("ok", True):
            result.append({"id": record["id"], "kind": "unknown", "accepted": False, "rows": []})
            continue
        answers, candidates = record["answers"], record["candidates"]
        def select(key, values, field):
            selected = answers.get(key, {}).get("choice")
            return next((v[field] for v in values if v["id"] == selected), None)
        kind = answers.get("document_kind", {}).get("choice", "unknown")
        accepted = answers.get("document_kind", {}).get("confidence", 0) >= .62 and (kind != "invoice" or answers.get("has_purchase_evidence", {}).get("noul", 0) >= .72)
        rows = []
        for row in candidates.get("rows", []):
            rid = row["id"].replace(".", "_")
            if answers.get(f"row_{rid}_purchase", {}).get("noul", 0) < .72:
                continue
            rows.append({"desc": row["text"], **{field: select(f"row_{rid}_{role}", row["numbers"], "value")
                        for role, field in [("qty", "quantity"), ("unit_price_ht", "unit_price"), ("line_ht", "line_total")]}})
        result.append({"id": record["id"], "kind": kind, "accepted": accepted,
                       "vendor": select("supplier", candidates.get("suppliers", []), "raw"),
                       "invoice_date": select("invoice_date", candidates.get("dates", []), "iso"),
                       "totals": {role: select(f"total_{role}", candidates.get("amounts", []), "value") for role in ("ht", "vat", "ttc")}, "rows": rows})
    return result


def score_document(ref, pred):
    refs = [{**r, "quantity": r.get("qty") if r.get("qty") is not None else r.get("quantity")} for r in ref.get("rows", [])]
    rows = pred.get("rows", [])
    if len(rows) > 500 or len(refs) > 500:
        raise ValueError("row_limit")
    pairs, missing, extra, ambiguous = align(refs, rows)
    fields = {}
    for key, convert in [("invoice_date", iso_date), ("vendor", lambda v: norm(v) or None)]:
        fields[key] = field_metric(ref.get(key), pred.get(key), convert)
    for key in ("ht", "vat", "ttc"):
        fields[key] = field_metric(ref.get("totals", {}).get(key), pred.get("totals", {}).get(key))
    matched = {key: Counter() for key in FIELDS}
    coverage = {key: Counter() for key in FIELDS}
    matched_by_ref = {r: p for r, p, _ in pairs}
    for r, reference in enumerate(refs):
        for key in FIELDS:
            actual = rows[matched_by_ref[r]].get(key) if r in matched_by_ref else None
            metric = field_metric(reference.get(key), actual)
            coverage[key].update(metric)
            if r in matched_by_ref:
                matched[key].update(metric)
    numeric_wrong = sum(v["wrong"] for v in matched.values())  # Includes LINE TOTAL, unlike the old scorer.
    wrong_rows = sum(any(field_metric(refs[r].get(key), rows[p].get(key))["wrong"] for key in FIELDS) for r, p, _ in pairs)
    field_wrong = sum(v["wrong"] for v in fields.values())
    accepted_invoice = pred.get("accepted", False) and pred.get("kind") == "invoice"
    true_invoice = ref.get("is_purchase_invoice") is True
    labelled_kind = isinstance(ref.get("is_purchase_invoice"), bool)
    complete = ref.get("rows_complete") is True
    # No statistical safety claim can come from agent-only, partial, unlabelled or heuristic-aligned references.
    qualified = (ref.get("independently_adjudicated") is True and complete and labelled_kind
                 and all(not v["unlabelled"] for v in fields.values())
                 and all(not v["unlabelled"] for v in coverage.values())
                 and all(basis == "source" for _, _, basis in pairs) and not ambiguous)
    known_error = field_wrong > 0 or numeric_wrong > 0 or (complete and bool(missing or extra)) or (labelled_kind and not true_invoice)
    arithmetic = None
    totals = [numeric(r.get("line_total")) for r in rows]
    ht = numeric(pred.get("totals", {}).get("ht"))
    if ht is not None and totals and all(v is not None for v in totals):
        arithmetic = abs(sum(totals, Decimal(0)) - ht) <= Decimal("0.02")
    return {"id": pred["id"], "reference_invoice": ref.get("is_purchase_invoice"), "predicted_invoice": pred.get("kind") == "invoice",
            "accepted_type_decision": bool(pred.get("accepted")), "accepted_invoice": bool(accepted_invoice),
            "qualified_reference": qualified, "accepted_invoice_known_error": bool(accepted_invoice and known_error),
            "fields": fields, "matched_numeric": matched, "reference_numeric_coverage": coverage,
            "reference_rows": len(refs), "predicted_rows": len(rows), "matched_rows": len(pairs),
            "missing_rows": missing, "extra_rows": extra, "ambiguous_predictions": ambiguous,
            "text_heuristic_matches": sum(b == "text_heuristic" for _, _, b in pairs),
            "wrong_checked_rows": wrong_rows, "wrong_checked_fields": numeric_wrong, "arithmetic_reconciled": arithmetic}


def score(references, predictions):
    documents = []
    missing_reference = []
    if len({p["id"] for p in predictions}) != len(predictions):
        raise ValueError("duplicate_prediction_id")
    for pred in predictions:
        if pred["id"] not in references:
            missing_reference.append(pred["id"]); continue
        documents.append(score_document(references[pred["id"]], pred))
    summary = Counter(documents=len(documents), missing_reference=len(missing_reference))
    for d in documents:
        summary["accepted_type_decisions"] += d["accepted_type_decision"]
        summary["accepted_invoice_decisions"] += d["accepted_invoice"]
        summary["accepted_invoices_with_known_errors"] += d["accepted_invoice_known_error"]
        summary["accepted_invoices_with_unqualified_references"] += d["accepted_invoice"] and not d["qualified_reference"]
        if d["reference_invoice"] is not None:
            summary["TP" if d["reference_invoice"] and d["predicted_invoice"] else "FN" if d["reference_invoice"] else "FP" if d["predicted_invoice"] else "TN"] += 1
    return {"schema": "invoice-evaluation-v1", "qualification_scope": "kind_header_totals_and_billed_numeric_rows_only",
            "summary": summary, "documents": documents,
            "missing_reference_ids": missing_reference,
            "warning": "Matched-field agreement is not recall, precision, independent adjudication or write qualification. Buyer, invoice identity, unit/pack/price-base semantics and normalized prices remain unmeasured by this diagnostic scorer."}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("references", type=Path)
    parser.add_argument("run", type=Path)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    raw = json.loads(args.run.read_text())
    predictions = adapt_run(raw)
    # Open only references for explicitly requested run IDs, never scan a held-out reference directory.
    refs = {}
    for pred in predictions:
        if not re.fullmatch(r"[A-Za-z0-9_-]+", pred["id"]):
            raise ValueError("invalid_reference_id")
        path = args.references / f"{pred['id']}.json"
        if path.exists(): refs[pred["id"]] = json.loads(path.read_text())
    result = json.dumps(score(refs, predictions), indent=2)
    if args.output:
        with args.output.open("x") as output: output.write(result + "\n")  # Never overwrite predecessors or old runs.
    else:
        print(result)


if __name__ == "__main__":
    main()
