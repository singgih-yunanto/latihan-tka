# SDIT Al Muqorrobin Kelas 6 — Question Bank Blueprint

Practice for the school's own end-of-semester test (SAS, Sumatif Akhir
Semester), grade 6. The machine-readable source of truth is `exam.json` in this
folder; if the two disagree, `exam.json` wins and this document must be updated.
How exams in general are defined is in `docs/EXAMS.md`.

> Questions are written in the language of the subject (Basa Sunda in Sundanese,
> PAI in Indonesian). Only this guidance is in English.

## 1. Subjects are split by semester

Each subject of the school's kisi-kisi becomes one subject **per semester**:
`<subject>_smt1`, `<subject>_smt2`. An assignment picks the semester it is
practising for; the ranking board covers the whole year.

| Subject key | Label | Strands (target) |
|---|---|---|
| `basa_sunda_smt1` | Basa Sunda · Semester 1 | `riwayat_hirup` Pelajaran 1 (25), `aksara_sunda` Pelajaran 2 (25) |
| `pai_smt1` | PAI · Semester 1 | `haji_umrah` (20), `asmaul_husna` (18), `adab_makan_minum` (12) |

A real SAS paper is about **25 items in 60 minutes** per subject (144 s per
item); the bank aims at **50 items per subject per semester**, two full papers
without repeats. Competencies are the same for every subject: `mengingat`,
`memahami`, `menerapkan`, `menalar`.

## 2. Sources

Questions follow the books the class uses. Use their facts, terms and examples
in your own wording; never copy an exercise.

| Subject | Book | Chapters |
|---|---|---|
| Basa Sunda | *Sasaka Basa pikeun SD/MI Kelas VI Fase C* (Tim Bima Persada) | Pelajaran 1 *Neangan élmu tina riwayat hirup*, Pelajaran 2 *Nulis aksara Sunda* |
| PAI | *Pendidikan Agama Islam Kelas 6 SD* (Dr. Abas Mansur Tamam; JSIT Indonesia / NF Peduli) | Manasik haji & umrah; Asmaul Husna (Ash-Shamad, Al-Qadir, Al-Muqtadir, Al-Muqaddim, Al-Mu'akhkhir, Al-Baqi); adab makan & minum |

## 3. Writing rules

- **Ids:** `amq6-sun-0001…` for Basa Sunda, `amq6-pai-0001…` for PAI; stimuli
  `amq6-stim-001…`. Ids are unique across every exam in the app.
- **Batch files:** `sunda1-<strand>-NN.json`, `pai1-<strand>-NN.json`.
- **Basa Sunda** items are written in Sundanese, with é/eu spelled as in the
  book. Riwayat hirup questions hang off a passage (stimulus).
- **Aksara Sunda** goes in as plain Unicode text (U+1B80–1BBF). The app bundles
  Noto Sans Sundanese, so it shows on every device. Give the Latin reading in
  the explanation.
- **PAI** items are in Indonesian. Names of Allah, du'a and key terms appear in
  Arabic with a Latin transliteration, spelled the same way in every item.
  Put an ayat or du'a in a paragraph of its own (blank lines around it): a
  paragraph that opens with Arabic is shown right to left, with larger
  letters. Arabic in the middle of a Latin sentence stays inline.
- Story-based items (a short situation, as in the book's *Latihan Cerita dan
  Situasi*) use invented names and new wording, never the book's story.
- Mix about 70% `pg`, 20% `pgk_multi`, 10% `pgk_kategori`; difficulty about
  30% mudah, 50% sedang, 20% sulit.
- Options are shuffled: no "semua benar" or "A dan C".

## 4. Adding a batch

```bash
npm run bank:validate
npm run bank:sync
npm run bank:stats -- --ujian sdit-amq-6
```
