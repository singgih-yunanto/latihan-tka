# Exams (ujian)

The app runs any number of exams side by side. TKA SD is the first; a school
tryout, another entrance test or a different grade's exam can sit next to it.
An exam is **data, not code**: adding one needs new content files only, never a
rebuild.

## Layout

```
content/exams/
  tka-sd/
    exam.json        definition: subjects, strands, targets, timing, scoring
    BLUEPRINT.md     authoring rules for writers (optional, for people)
    bank/*.json      question batches, same format as always
  <another-id>/
    exam.json
    bank/*.json
content/assets/      raster figures, shared by every exam
```

The folder decides which exam a bank file belongs to; bank files carry no exam
field. `bank:sync` copies every `exam.json` into the `exams` table and tags each
stimulus and question with its exam.

## What is shared and what is not

| Shared by every exam | Per exam |
|---|---|
| The three question formats: `pg`, `pgk_multi`, `pgk_kategori` | Subjects, strands, competencies and bank targets |
| The difficulty levels: `mudah`, `sedang`, `sulit` | Which formats it uses |
| Question and stimulus ids (must be unique across all exams) | Real-paper size and time, hence the proportional time limit |
| "Never the same question twice" for a student | Scoring rules and the ranking minimum |
| Raster figures in `content/assets/` | Its own ranking board, analytics and bank view |

Subject keys are scoped to their exam: two exams may both have `matematika`
without mixing. Ids, however, share one table, so give a new exam's ids a
prefix of their own (TKA SD uses `mtk-…`, `bi-…`, `ipas-…`; a tryout might
use `smp-mtk-0001`). `bank:validate` rejects a clash.

## `exam.json`

```jsonc
{
  "id": "tryout-smp",                 // must equal the folder name; lowercase, digits, hyphens
  "nama": "Tryout SMP",               // shown in the app
  "deskripsi": "Latihan masuk SMP",   // optional, shown on the assignment form
  "urutan": 2,                        // order in lists and tabs; lower first
  "aktif": true,                      // false: keeps results, takes no new assignments
  "subjects": [
    {
      "key": "matematika",            // lowercase, digits, underscores
      "label": "Matematika",
      "short": "MTK",                 // optional short label for tight spaces
      "provisional": false,           // true marks a framework we derived ourselves
      "itemsInRealExam": 40,          // one real paper of this subject...
      "minutesInRealExam": 60,        // ...and its time: 90 s per item here
      "bankTarget": 160,
      "domains": [ { "key": "aljabar", "label": "Aljabar", "target": 60 }, ... ],
      "competencies": [ { "key": "penalaran", "label": "Penalaran" }, ... ]
    }
  ],
  "questionTypes": ["pg", "pgk_multi"],                  // optional; all three by default
  "typeMix": { "pg": 0.8, "pgk_multi": 0.2 },            // optional, for bank:stats; shares add to 1
  "difficultyMix": { "mudah": 0.3, "sedang": 0.5, "sulit": 0.2 }, // optional; drives "komposisi asli" draws
  "scoring": { "partialCredit": false, "wrongPenalty": 0.25 },     // optional; TKA rules by default
  "ranking": { "minItems": 20 }                           // optional
}
```

### Timing

The **Sesuai ujian** time limit gives each question its subject's real pace:
`minutesInRealExam × 60 / itemsInRealExam` seconds. TKA SD is 75 × 60 / 30 =
150 s. An assignment mixing subjects adds them up. The duration is fixed when
the assignment is created.

### Scoring

Every item is worth at most 1 point.

- `partialCredit` (default `true`): `pgk_multi` and `pgk_kategori` earn part of a
  point for a partly right answer. With `false` they are all-or-nothing.
- `wrongPenalty` (default `0`): points taken off for a **wrong** `pg` answer. A
  blank answer costs nothing. Points can then go below zero, but the score shown
  never does.

The rules are frozen on each assignment when it is created, so editing
`exam.json` later never changes a score already given — the same promise the
item snapshots make for answer keys.

## Adding an exam

1. Create `content/exams/<id>/exam.json` as above.
2. Write batches in `content/exams/<id>/bank/`, following `docs/FIGURE-GUIDE.md`
   and, if you write one, the exam's own `BLUEPRINT.md`.
3. Check and load:

   ```bash
   npm run bank:validate            # checks every exam's files against its exam.json
   npm run bank:sync
   npm run bank:stats -- --ujian <id>
   ```

4. Ship it like any batch: commit, push, then on the server
   `sudo -u tka bash /opt/tka/deploy/add-questions.sh`. No restart needed.

5. Enrol the students who take it (next section).

The exam then appears on the assignment form, and once someone finishes work in
it, as its own tab on **Peringkat**, **Analitik** and **Bank soal**.

### Scripts beyond Latin and Arabic

Latin and Arabic text display on every device. Other scripts may not: iOS,
iPadOS and Windows have no font for aksara Sunda, for example. Such a script
needs a bundled open-licence font in `public/fonts/` and an `@font-face` with a
`unicode-range` in `src/app/globals.css`, so it only loads where the script
appears. Noto Sans Sundanese is already bundled this way; aksara Jawa or other
scripts would follow the same pattern. `src/proxy.ts` already allows
`font-src 'self'`.

Arabic needs no bundled font, but at body size its harakat are too small to
read. `globals.css` therefore draws Arabic letters alone from a local system
font scaled up (`size-adjust`), and `renderRichText` gives a paragraph that
opens with Arabic `dir="rtl"`, so an ayat or du'a written as its own paragraph
reads right to left with extra line height.

## Enrolling students

Each student follows one or more exams (table `exam_students`). Enrolment
decides who can be **given work** in an exam and who appears on its **ranking
board** and **analytics**. Students who were there before enrolment existed were
put in TKA SD by the migration.

- **Admin → Kelola akun**: every student row has an *Ujian* line with one
  button per exam. A filled button (✓) means enrolled; press it to toggle.
- **New students** follow every active exam by default. When more than one
  exam is active, the *Tambah akun* form shows a checkbox per exam instead.
  `npm run seed:users` enrols into every active exam, so run `bank:sync` first.
- **Taking a student out** keeps their past attempts and results; they only
  stop receiving new work in that exam and drop off its board.
- Parents and students only see ranking and analytics tabs for the exams they
  (or their children) follow.

## Retiring an exam

Set `"aktif": false` and sync. Its results, labels and ranking stay; it just
stops being offered for new assignments. Removing the folder has the same effect:
sync deactivates an exam whose folder is gone, and its questions, but never
deletes them, so old results keep their labels.
