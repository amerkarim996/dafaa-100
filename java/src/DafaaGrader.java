import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

/**
 * Dafaa-100 grader — نفس منطق التصحيح اللي على السيرفر، من سطر الأوامر.
 *
 * ملف المفتاح (بيتولد من tools/bank.py key <examId> --out key.tsv):
 *   <examId> \t <passMark> \t <count>
 *   <questionId> \t <correctIndex>
 * ملف إجابات الطالب:
 *   <questionId> \t <chosenIndex>
 *
 * الاستخدام:
 *   javac -d out java/src/DafaaGrader.java
 *   java -cp out DafaaGrader --key physics.key.tsv --answers answers.tsv --name "أحمد محمد علي"
 *   java -cp out DafaaGrader --selftest
 */
public final class DafaaGrader {

    public record Result(int correct, int total, double percent, int passMark, boolean passed, String serial) {}

    public static Result grade(List<Integer> keys, Map<Integer, Integer> answers, int passMark, Random random) {
        int correct = 0;
        for (int i = 0; i < keys.size(); i++) {
            Integer chosen = answers.get(i);
            if (chosen != null && chosen.intValue() == keys.get(i).intValue()) correct++;
        }
        int total = keys.size();
        double percent = total == 0 ? 0.0 : Math.round((correct * 1000.0 / total)) / 10.0;
        boolean passed = total > 0 && (correct * 100.0 / total) >= passMark;
        String serial = passed ? makeSerial(random) : null;
        return new Result(correct, total, percent, passMark, passed, serial);
    }

    public static String makeSerial(Random random) {
        String stamp = LocalDate.now().format(DateTimeFormatter.BASIC_ISO_DATE);
        StringBuilder sb = new StringBuilder("100-").append(stamp).append('-');
        String alphabet = "ABCDEF0123456789";
        for (int i = 0; i < 6; i++) sb.append(alphabet.charAt(random.nextInt(alphabet.length())));
        return sb.toString();
    }

    public static void main(String[] args) throws IOException {
        Map<String, String> opts = new LinkedHashMap<>();
        for (int i = 0; i < args.length; i++) {
            if (args[i].startsWith("--")) {
                String key = args[i].substring(2);
                if (key.equals("selftest")) { opts.put(key, "true"); continue; }
                opts.put(key, i + 1 < args.length ? args[++i] : "");
            }
        }
        if (opts.containsKey("selftest")) { selftest(); return; }
        if (!opts.containsKey("key") || !opts.containsKey("answers")) {
            System.err.println("الاستخدام: DafaaGrader --key key.tsv --answers answers.tsv [--name الاسم] [--json]");
            System.exit(2);
        }
        List<String> keyLines = Files.readAllLines(Path.of(opts.get("key")), StandardCharsets.UTF_8);
        String[] head = keyLines.get(0).split("\t");
        String examId = head[0];
        int passMark = Integer.parseInt(head[1].trim());
        List<Integer> keys = new ArrayList<>();
        for (int i = 1; i < keyLines.size(); i++) {
            if (keyLines.get(i).isBlank()) continue;
            keys.add(Integer.parseInt(keyLines.get(i).split("\t")[1].trim()));
        }
        Map<Integer, Integer> answers = new LinkedHashMap<>();
        for (String line : Files.readAllLines(Path.of(opts.get("answers")), StandardCharsets.UTF_8)) {
            if (line.isBlank()) continue;
            String[] parts = line.split("\t");
            int index = Integer.parseInt(parts[0].replaceAll("\\D", "")) - 1; // q1 -> 0
            answers.put(index, Integer.parseInt(parts[1].trim()));
        }
        String name = opts.getOrDefault("name", "طالب");
        Result r = grade(keys, answers, passMark, new Random());
        if (opts.containsKey("json")) {
            System.out.printf(
                "{\"exam\":\"%s\",\"name\":\"%s\",\"correct\":%d,\"total\":%d,\"percent\":%.1f,\"passMark\":%d,\"passed\":%b,\"serial\":%s}%n",
                examId, name, r.correct(), r.total(), r.percent(), r.passMark(), r.passed(),
                r.serial() == null ? "null" : "\"" + r.serial() + "\"");
        } else {
            System.out.printf("الامتحان: %s%nالطالب: %s%nالدرجة: %d من %d (%.1f%%)%nالحد: %d%%%n%s%n",
                examId, name, r.correct(), r.total(), r.percent(), r.passMark(),
                r.passed() ? "النتيجة: ناجح — شهادة رقم " + r.serial() : "النتيجة: لم يصل لحد الشهادة");
        }
    }

    static void selftest() {
        List<Integer> keys = List.of(0, 1, 2, 3, 1, 0, 2, 3, 1, 0, 2, 3);
        Map<Integer, Integer> answers = new LinkedHashMap<>();
        for (int i = 0; i < 9; i++) answers.put(i, keys.get(i));
        Result nine = grade(keys, answers, 75, new Random(1));
        assertTrue(nine.correct() == 9 && nine.total() == 12, "9/12 correct count");
        assertTrue(Math.abs(nine.percent() - 75.0) < 1e-9, "75 percent");
        assertTrue(nine.passed() && nine.serial() != null, "75 percent passes and issues a serial");
        assertTrue(nine.serial().matches("100-\\d{8}-[A-F0-9]{6}"), "serial format");

        answers.remove(8);
        Result eight = grade(keys, answers, 75, new Random(1));
        assertTrue(eight.correct() == 8 && !eight.passed() && eight.serial() == null, "8/12 fails, no serial");
        assertTrue(Math.abs(eight.percent() - 66.7) < 1e-9, "66.7 percent");

        Map<Integer, Integer> empty = new LinkedHashMap<>();
        Result none = grade(keys, empty, 75, new Random(1));
        assertTrue(none.correct() == 0 && !none.passed(), "empty answers fail");

        Result all = grade(keys, Map.of(0, 0, 1, 1, 2, 2, 3, 3, 4, 1, 5, 0, 6, 2, 7, 3, 8, 1, 9, 0, 10, 2, 11, 3), 75, new Random(1));
        assertTrue(all.correct() == 12 && all.percent() == 100.0, "full marks");
        System.out.println("✓ selftest: 6 checks passed");
    }

    static void assertTrue(boolean condition, String label) {
        if (!condition) throw new AssertionError("failed: " + label);
    }
}
