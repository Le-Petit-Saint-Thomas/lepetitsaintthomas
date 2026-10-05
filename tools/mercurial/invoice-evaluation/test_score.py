import copy
from decimal import Decimal
import unittest
from score import adapt_run, align, field_metric, iso_date, numeric, score, score_document


class ScorerTests(unittest.TestCase):
    def fixture(self):
        ref = {"is_purchase_invoice": True, "vendor": "Synthetic supplier", "invoice_date": "2025-02-21",
               "totals": {"ht": 12, "vat": 0, "ttc": 12}, "rows_complete": True,
               "independently_adjudicated": True,
               "rows": [{"source_row_id": "page1-row1", "desc": "Synthetic flour", "qty": 2, "unit_price": 6, "line_total": 12}]}
        pred = {**copy.deepcopy(ref), "id": "synthetic", "kind": "invoice", "accepted": True,
                "rows": [{"source_row_id": "page1-row1", "desc": "Synthetic flour", "quantity": 2, "unit_price": 6, "line_total": 12}]}
        return ref, pred

    def test_iso_precedes_day_first_and_calendar_is_validated(self):
        self.assertEqual(iso_date("2025-02-21"), "2025-02-21")
        self.assertEqual(iso_date("21/02/2025"), "2025-02-21")
        self.assertEqual(iso_date("10/09/26"), "2026-09-10")
        self.assertIsNone(iso_date("2025-02-29"))
        self.assertEqual(iso_date("2024-02-29"), "2024-02-29")
        self.assertIsNone(iso_date("prefix 21/02/2025"))

    def test_null_is_not_zero_or_an_incorrect_answer(self):
        self.assertEqual(field_metric(None, 99), {"unlabelled": 1})
        self.assertEqual(field_metric(0, 0)["correct"], 1)
        self.assertEqual(field_metric(0, None)["wrong"], 1)
        self.assertIsNone(numeric("NaN"))
        self.assertEqual(numeric("12 370,59"), Decimal("12370.59"))

    def test_wrong_line_total_is_an_accepted_invoice_error(self):
        ref, pred = self.fixture(); pred["rows"][0]["line_total"] = 11
        result = score_document(ref, pred)
        self.assertTrue(result["accepted_invoice_known_error"])
        self.assertEqual(result["matched_numeric"]["line_total"]["wrong"], 1)
        self.assertFalse(result["arithmetic_reconciled"])

    def test_wrong_rows_are_not_a_count_of_wrong_fields(self):
        ref, pred = self.fixture(); pred["rows"][0].update(quantity=99, unit_price=99, line_total=99)
        result = score_document(ref, pred)
        self.assertEqual(result["wrong_checked_rows"], 1)
        self.assertEqual(result["wrong_checked_fields"], 3)

    def test_missing_extra_and_ambiguous_rows_do_not_disappear(self):
        ref, pred = self.fixture(); pred["rows"] = []
        result = score_document(ref, pred)
        self.assertEqual(result["missing_rows"], [0])
        self.assertEqual(result["reference_numeric_coverage"]["quantity"]["missing_prediction"], 1)
        self.assertEqual(result["matched_numeric"]["quantity"]["checked"], 0)
        ref, pred = self.fixture(); pred["rows"].append(copy.deepcopy(pred["rows"][0]))
        result = score_document(ref, pred)
        self.assertTrue(result["ambiguous_predictions"])
        self.assertFalse(result["qualified_reference"])
        self.assertLessEqual(result["matched_rows"], result["reference_rows"])

    def test_matching_is_one_to_one_and_independent_of_values(self):
        reference = [{"desc": "Red flour", "quantity": 1}, {"desc": "Green flour", "quantity": 2}]
        predictions = [{"desc": "Green flour", "quantity": 100}, {"desc": "Red flour", "quantity": 200}]
        pairs, missing, extra, _ = align(reference, predictions)
        self.assertEqual({(r, p) for r, p, _ in pairs}, {(0, 1), (1, 0)})
        self.assertFalse(missing or extra)

    def test_supplier_first_token_no_longer_implies_same_legal_entity(self):
        ref, pred = self.fixture(); pred["vendor"] = "Synthetic unrelated company"
        self.assertEqual(score_document(ref, pred)["fields"]["vendor"]["wrong"], 1)

    def test_agent_or_partial_reference_cannot_qualify_even_with_all_numbers_correct(self):
        ref, pred = self.fixture()
        self.assertTrue(score_document(ref, pred)["qualified_reference"])
        ref.pop("independently_adjudicated")
        self.assertFalse(score_document(ref, pred)["qualified_reference"])
        ref["independently_adjudicated"] = True; ref["rows_complete"] = False
        self.assertFalse(score_document(ref, pred)["qualified_reference"])

    def test_type_acceptance_is_not_an_invoice_write_denominator(self):
        ref, pred = self.fixture()
        negative = {"id": "quote", "kind": "quote", "accepted": True, "rows": []}
        result = score({"synthetic": ref, "quote": {"is_purchase_invoice": False}}, [pred, negative])
        self.assertEqual(result["summary"]["accepted_type_decisions"], 2)
        self.assertEqual(result["summary"]["accepted_invoice_decisions"], 1)
        self.assertEqual(result["summary"]["TP"], 1)
        self.assertEqual(result["summary"]["TN"], 1)

    def test_matching_reconciliation_cannot_certify_the_date(self):
        ref, pred = self.fixture(); pred["invoice_date"] = "2025-03-21"
        result = score_document(ref, pred)
        self.assertTrue(result["arithmetic_reconciled"])
        self.assertTrue(result["accepted_invoice_known_error"])

    def test_duplicate_document_ids_cannot_inflate_the_sample(self):
        ref, pred = self.fixture()
        with self.assertRaisesRegex(ValueError, "duplicate_prediction_id"):
            score({pred["id"]: ref}, [pred, pred])

    def test_legacy_adapter_keeps_missing_fields_and_exact_choices(self):
        run = {"results": [{"id": "L01", "call": {"ok": True}, "answers": {
            "document_kind": {"choice": "invoice", "confidence": 1}, "has_purchase_evidence": {"noul": 1},
            "row_g_1_purchase": {"noul": 1}, "row_g_1_qty": {"choice": "n0"}},
            "candidates": {"rows": [{"id": "g.1", "text": "Synthetic flour", "numbers": [{"id": "n0", "value": 0}]}]}}]}
        pred = adapt_run(run)[0]
        self.assertEqual(pred["rows"][0]["quantity"], 0)
        self.assertIsNone(pred["rows"][0]["unit_price"])
        self.assertTrue(pred["accepted"])


if __name__ == "__main__":
    unittest.main()
