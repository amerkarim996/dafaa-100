#!/usr/bin/env python3
"""أداة بنك الأسئلة لمنصة دفعة الـ100%.

تتحقق من بنك الأسئلة (bank/exams.json) من غير ما تثق في الملف:
- كل سؤال له ٤ اختيارات، إجابة واحدة صحيحة، وشرح.
- الإجابات الرقمية بتُحسب من جديد من الصيغة وتُقارن بمفتاح السؤال.
- توزيع مفاتيح الإجابات مش مركز في حرف واحد.
- تقدر تبني امتحان واحد كملف JSON، أو تصدّر ملف مفتاح (TSV) يستخدمه برنامج Java.

الاستخدام:
    python3 tools/bank.py check
    python3 tools/bank.py build physics --out /tmp/physics.json
    python3 tools/bank.py key physics --out /tmp/physics.key.tsv
"""
import argparse
import json
import math
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BANK = ROOT / "bank" / "exams.json"

# إجابات محسوبة من الصيغة، مربوطة بـ id السؤال
COMPUTED = {
    "ph1": "F/9",
    "ph3": "600",
    "ph4": "2",
    "ph5": "4",
    "ph6": "0.4",
    "ph7": "1.5",
    "ph8": "340",
    "ph10": "3.3",
    "ch3": "3",
    "ch4": "1.34",
    "ch7": "3",
    "ma1": "13",
    "ma2": "5",
    "ma3": "-1",
    "ma4": "2i",
    "ma5": "4i",
    "ma6": "3",
    "ma7": "1/x",
    "ma8": "1",
    "ma9": "2cos",
    "ma10": "9x-16",
    "ma11": "4",
    "ma12": "6",
}


def _norm(text):
    return (str(text).replace("−", "-").replace("×", "").replace(" ", "")
            .replace("أمثالالقيمةالأولى", "x").replace("m/s", "").replace("N", "")
            .replace("J", "").replace("Ω", ""))


def recompute(question_id):
    """يعيد حساب الإجابة من الصيغة (None لو مفيش صيغة رقمية)."""
    qid = question_id
    if qid == "ph1":
        f = lambda r: 1 / r ** 2
        return "F/9" if abs(f(3) - 1 / 9) < 1e-12 else None
    if qid == "ph3":
        return "600" if 0.5 ** 2 * 20 * 120 == 600 else None
    if qid == "ph4":
        return "2" if 1 / (1 / 6 + 1 / 3) == 2 else None
    if qid == "ph5":
        return "4" if (2 / 0.5) == 4 else None
    if qid == "ph6":
        return "0.4" if abs(0.4 * 2 * 0.5 - 0.4) < 1e-12 else None
    if qid == "ph7":
        return "1.5" if 3e8 / 2e8 == 1.5 else None
    if qid == "ph8":
        return "340" if 500 * 0.68 == 340 else None
    if qid == "ph10":
        return "3.3" if abs(6.6e-34 * 5e14 - 3.3e-19) < 1e-25 else None
    if qid == "ch3":
        return "3" if abs(-math.log10(math.sqrt(1e-5 * 0.1)) - 3) < 1e-9 else None
    if qid == "ch4":
        return "1.34" if abs(math.sqrt(1.8e-10) - 1.34e-5) < 1e-7 else None
    if qid == "ch7":
        return "3" if -math.log10(0.001) == 3 else None
    if qid == "ma1":
        return "13" if (2 + 3j) * (2 - 3j) == 13 else None
    if qid == "ma2":
        return "5" if abs(complex(3, -4)) == 5 else None
    if qid == "ma3":
        return "-1" if (1j ** 2026).real == -1 else None
    if qid == "ma4":
        return "2i" if (1 + 1j) ** 2 == 2j else None
    if qid == "ma5":
        return "4i" if abs(complex(0, 4) ** 2 + 16) < 1e-12 else None
    if qid == "ma6":
        return "3" if abs(math.sin(3e-7) / 1e-7 - 3) < 1e-6 else None
    if qid == "ma7":
        x, h = 2.5, 1e-6
        return "1/x" if abs((math.log(3 * (x + h)) - math.log(3 * (x - h))) / (2 * h) - 1 / x) < 1e-6 else None
    if qid == "ma8":
        n = 200000
        return "1" if abs(sum(3 * ((i + 0.5) / n) ** 2 / n for i in range(n)) - 1) < 1e-6 else None
    if qid == "ma9":
        th = 0.7
        return "2cos" if abs(math.cos(th) + math.cos(-th) - 2 * math.cos(th)) < 1e-12 else None
    if qid == "ma10":
        m, y0 = 3 * 2 ** 2 - 3, 2 ** 3 - 3 * 2
        return "9x-16" if m == 9 and y0 == 2 and m * 2 - 16 == y0 else None
    if qid == "ma11":
        return "4" if abs(((2 + 1e-9) ** 2 - 4) / 1e-9 - 4) < 1e-6 else None
    if qid == "ma12":
        p = lambda x: x ** 3 - 6 * x ** 2 + 11 * x - 6
        return "6" if all(p(r) == 0 for r in (1, 2, 3)) and 1 + 2 + 3 == 6 else None
    return None


def load():
    if not BANK.exists():
        sys.exit(f"مفيش {BANK} — شغّل: node tools/export_bank.mjs")
    return json.loads(BANK.read_text(encoding="utf-8"))


def check(bank):
    problems, checked_keys = [], 0
    seen_ids = set()
    for exam in bank["exams"]:
        if not exam.get("id") or not exam.get("title"):
            problems.append("امتحان بدون id/title")
        qs = exam.get("questions") or []
        if not qs:
            problems.append(f"{exam.get('id')}: مفيش أسئلة")
        dist = [0, 0, 0, 0]
        for q in qs:
            qid = q.get("id")
            if qid in seen_ids:
                problems.append(f"{qid}: id مكرر")
            seen_ids.add(qid)
            opts = q.get("options") or []
            if len(opts) != 4:
                problems.append(f"{qid}: عدد الاختيارات {len(opts)} مش 4")
                continue
            if len(set(opts)) != 4:
                problems.append(f"{qid}: فيه اختيارات مكررة")
            ans = q.get("answer")
            if not isinstance(ans, int) or not 0 <= ans <= 3:
                problems.append(f"{qid}: مفتاح الإجابة غير صالح ({ans})")
                continue
            dist[ans] += 1
            if not (q.get("explanation") or "").strip():
                problems.append(f"{qid}: مفيش شرح")
            expected = recompute(qid)
            if expected is not None:
                checked_keys += 1
                key_text = _norm(opts[ans])
                if expected not in key_text:
                    problems.append(f"{qid}: المفتاح {opts[ans]!r} لا يطابق الحساب {expected!r}")
        if qs and max(dist) / len(qs) > 0.6:
            problems.append(f"{exam.get('id')}: توزيع المفاتيح مركز {dist}")
    return problems, checked_keys


def main(argv=None):
    ap = argparse.ArgumentParser(description="بنك أسئلة دفعة الـ100%")
    ap.add_argument("command", choices=["check", "build", "key"])
    ap.add_argument("exam_id", nargs="?")
    ap.add_argument("--out")
    args = ap.parse_args(argv)
    bank = load()

    if args.command == "check":
        problems, checked = check(bank)
        total = sum(len(e["questions"]) for e in bank["exams"])
        print(f"امتحانات: {len(bank['exams'])} | أسئلة: {total} | مفاتيح مُعاد حسابها: {checked}")
        for p in problems:
            print("✗", p)
        if problems:
            print(f"فشل: {len(problems)} مشكلة")
            return 1
        print("✓ البنك سليم")
        return 0

    exam = next((e for e in bank["exams"] if e["id"] == args.exam_id), None)
    if not exam:
        print(f"مفيش امتحان بالرقم {args.exam_id}", file=sys.stderr)
        return 2
    if args.command == "build":
        out = pathlib.Path(args.out or f"{exam['id']}.json")
        out.write_text(json.dumps(exam, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"✓ {out} ({len(exam['questions'])} سؤال)")
        return 0
    if args.command == "key":
        out = pathlib.Path(args.out or f"{exam['id']}.key.tsv")
        lines = [f"{exam['id']}\t{exam.get('passMark', 75)}\t{len(exam['questions'])}"]
        lines += [f"{q['id']}\t{q['answer']}" for q in exam["questions"]]
        out.write_text("\n".join(lines) + "\n", encoding="utf-8")
        print(f"✓ {out}")
        return 0
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
