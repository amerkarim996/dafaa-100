"""اختبارات أداة بنك الأسئلة (unittest). التشغيل: python3 -m unittest discover -s tools -p 'test_*.py'"""
import json
import pathlib
import tempfile
import unittest

import bank


class BankTests(unittest.TestCase):
    def setUp(self):
        self.bank = bank.load()

    def test_bank_is_clean(self):
        problems, checked = bank.check(self.bank)
        self.assertEqual(problems, [])
        self.assertGreaterEqual(checked, 20, "لازم إعادة حساب ٢٠ مفتاحًا على الأقل")

    def test_four_exams_and_48_questions(self):
        self.assertEqual(len(self.bank["exams"]), 4)
        self.assertEqual(sum(len(e["questions"]) for e in self.bank["exams"]), 48)

    def test_every_question_has_four_unique_options_and_one_key(self):
        for exam in self.bank["exams"]:
            for q in exam["questions"]:
                self.assertEqual(len(q["options"]), 4, q["id"])
                self.assertEqual(len(set(q["options"])), 4, q["id"])
                self.assertIn(q["answer"], (0, 1, 2, 3), q["id"])
                self.assertTrue(q["explanation"].strip(), q["id"])

    def test_tampered_key_is_caught(self):
        tampered = json.loads(json.dumps(self.bank))
        q = next(q for e in tampered["exams"] for q in e["questions"] if q["id"] == "ph7")
        q["answer"] = (q["answer"] + 1) % 4
        problems, _ = bank.check(tampered)
        self.assertTrue(any("ph7" in p for p in problems), problems)

    def test_missing_explanation_is_caught(self):
        tampered = json.loads(json.dumps(self.bank))
        tampered["exams"][0]["questions"][0]["explanation"] = ""
        problems, _ = bank.check(tampered)
        self.assertTrue(any("مفيش شرح" in p for p in problems), problems)

    def test_build_writes_one_exam(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = pathlib.Path(tmp) / "physics.json"
            code = bank.main(["build", "physics", "--out", str(out)])
            self.assertEqual(code, 0)
            data = json.loads(out.read_text(encoding="utf-8"))
            self.assertEqual(data["id"], "physics")
            self.assertEqual(len(data["questions"]), 12)

    def test_key_file_matches_bank(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = pathlib.Path(tmp) / "physics.key.tsv"
            bank.main(["key", "physics", "--out", str(out)])
            lines = out.read_text(encoding="utf-8").strip().split("\n")
            exam = next(e for e in self.bank["exams"] if e["id"] == "physics")
            self.assertEqual(lines[0].split("\t")[0], "physics")
            self.assertEqual(len(lines) - 1, len(exam["questions"]))
            for line, q in zip(lines[1:], exam["questions"]):
                qid, key = line.split("\t")
                self.assertEqual(qid, q["id"])
                self.assertEqual(int(key), q["answer"])

    def test_unknown_exam_is_an_error(self):
        self.assertEqual(bank.main(["build", "nope", "--out", "/tmp/x.json"]), 2)


if __name__ == "__main__":
    unittest.main()
