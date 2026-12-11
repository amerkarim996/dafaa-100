# Java grader — نفس تصحيح المنصة من سطر الأوامر

`java/src/DafaaGrader.java` بيقرأ ملف مفتاح وملف إجابات ويطلع نفس نتيجة السيرفر: العدد الصح، النسبة،
حد الشهادة، وهل الطالب يستحق شهادة ورقمها.

```bash
# 1) صدّر بنك الأسئلة ومفتاح امتحان واحد
node tools/export_bank.mjs
python3 tools/bank.py key physics --out /tmp/physics.key.tsv

# 2) جهّز إجابات طالب (سؤال <TAB> اختيار)
printf 'q1\t1\nq2\t0\nq3\t2\n' > /tmp/answers.tsv

# 3) شغّل
javac -d /tmp/out java/src/DafaaGrader.java
java -cp /tmp/out DafaaGrader --key /tmp/physics.key.tsv --answers /tmp/answers.tsv --name "أحمد محمد علي" --json

# 4) اختبار ذاتي (٦ فحوص)
java -cp /tmp/out DafaaGrader --selftest
```

منطق التصحيح: الإجابة الصح = فهرس المفتاح، النسبة = صح/الإجمالي × ١٠٠ مقربة لرقم عشري واحد،
والشهادة بتصدر لما النسبة ≥ حد الشهادة (٧٥% افتراضيًا) وبرقم بصيغة `100-YYYYMMDD-XXXXXX`.
