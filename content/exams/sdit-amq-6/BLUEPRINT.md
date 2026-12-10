# SDIT Al Muqorrobin Kelas 6 — Question Bank Blueprint

Practice for the school's own end-of-semester test (SAS, Sumatif Akhir
Semester), grade 6. The machine-readable source of truth is `exam.json` in this
folder; if the two disagree, `exam.json` wins and this document must be updated.
How exams in general are defined is in `docs/EXAMS.md`.

> Questions are written in the language of the subject (Basa Sunda in Sundanese,
> PAI and Bahasa Indonesia in Indonesian). Only this guidance is in English.

## 1. Subjects are split by semester

Each subject of the school's kisi-kisi becomes one subject **per semester**:
`<subject>_smt1`, `<subject>_smt2`. An assignment picks the semester it is
practising for; the ranking board covers the whole year.

| Subject key | Label | Strands (target) |
|---|---|---|
| `basa_sunda_smt1` | Basa Sunda · Semester 1 | `riwayat_hirup` Pelajaran 1 (25), `aksara_sunda` Pelajaran 2 (25) |
| `pai_smt1` | PAI · Semester 1 | `haji_umrah` (20), `asmaul_husna` (18), `adab_makan_minum` (12) |
| `bahasa_arab_smt1` | Bahasa Arab · Semester 1 | `bilangan` Pelajaran 1 (20), `bulan_masehi` Pelajaran 2 (15), `jam` Pelajaran 3 (15) |
| `ipas_smt1` | IPAS · Semester 1 (provisional) | `organ_tubuh` (15), `energi` (12), `tata_surya` (12), `sejarah_kemerdekaan` (11) |
| `english_smt1` | English · Semester 1 | `unit1_environment` … `unit5_vacation` (10 each) |
| `pjok_smt1` | PJOK · Semester 1 | `bola_voli` (17), `bola_basket` (16), `kasti` (17) |
| `matematika_smt1` | Matematika · Semester 1 | `bilangan` (8), `uang` (6), `aljabar` (8), `waktu` (7), `keliling_luas` (8), `analisis_data` (7), `denah` (6) |
| `pkn_smt1` | PKN · Semester 1 | `sejarah_pancasila` Bab 1 (25), `norma_hak` Bab 2 (25) |
| `bahasa_indonesia_smt1` | Bahasa Indonesia · Semester 1 | `surat` (6), `cerpen` (7), `wawancara` (6), `fakta_opini` (6), `sinonim_antonim` (7, with ungkapan and peribahasa), `kalimat_langsung` (6), `majas` (6), `pidato` (6) |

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
| Bahasa Indonesia | *Modul Bahasa Indonesia Kelas 6* (the school's own module) | Bab 1 Indonesia Negeriku (cerpen, surat resmi & surel), Bab 2 Menjelajah Cakrawala (wawancara), Bab 3 Jelajah Nusantara (kalimat langsung & tak langsung, fakta & opini, majas), Bab 4 Jaga Bumi (sinonim & antonim), Bab 5 Generasi Emas (ungkapan, peribahasa, pidato) |

| Bahasa Arab | *Belajar Bahasa Arab Terpadu 6* | Pelajaran 1 bilangan 11–100.000 (21–99 read satuan + puluhan; 100–999 ratusan + satuan + puluhan; angka arab ٠–٩), Pelajaran 2 nama bulan Masehi (يناير … ديسمبر, قبل/بعد, ordinal dates), Pelajaran 3 jam (تَمَامًا, وَالرُّبُعُ, وَالنِّصْفُ, إِلَّا الرُّبُعَ) |

| English | The class coursebook (Units 1–9; its scope-and-sequence pages list each unit's vocabulary, structures and reading) | Unit 1 Our Environment (too much / too many / not enough, could), Unit 2 The Future (will), Unit 3 Great Ideas from the Past (past passive), Unit 4 A School Competition (present perfect: have you ever / never), Unit 5 What a Vacation! (more + adjective, as … as) |
| PJOK | *Pendidikan Jasmani, Olahraga, dan Kesehatan untuk SD/MI Kelas VI* | Bab 2 Permainan Net (bola voli), Bab 3 Permainan Lapangan (kasti). Bola basket is not in this book; at the user's request its items follow standard SD material (dribbling, chest/bounce/overhead pass, shooting, lay-up, pivot, traveling, double dribble, scoring). Voli and kasti items add the standard basic rules (players per team, touches per side). |
| Matematika | *Kumpulan Materi Matematika* (the school's own module; its footer still says Kelas 5) | Bab 1 Bilangan (asli, cacah, prima; nilai tempat to millions; operasi campuran; uang), Bab 2 Aljabar (picture puzzles, variables, pola bilangan), Bab 3 Denah (arah mata angin, koordinat Kartesius), Bab 4 Keliling & Luas, Bab 5 Waktu (abad, windu, dasawarsa, lustrum, durations), Bab 7 Analisis Data (mean, median, modus, piktogram, diagram). Bab 6 Bangun Ruang is not in the kisi-kisi. |
| PKN | The school's PKN module | Bab 1 Lahirnya Pancasila (BPUPKI, the Yamin / Soepomo / Soekarno proposals, Panitia Sembilan, Piagam Jakarta, PPKI 18 Agustus, nilai sila, sikap perumus), Bab 2 Norma, Hak, dan Kewajiban (four norms and their sanctions, 10 hak anak and Keppres 36/1990, hak and kewajiban in UUD 1945 Pasal 27–29) |

**IPAS** has no class book yet. Its items follow standard grade-6 material for
the four kisi-kisi topics (pernapasan, pencernaan, peredaran darah and their
health; hemat energi, energi alternatif, mitigasi perubahan iklim; tata surya,
rotasi and revolusi; pahlawan melawan penjajah, proklamasi, mempertahankan
kemerdekaan), so the subject is marked `provisional`. When the book arrives,
check the items against it and drop that flag.

English items are written in English; the passages (a letter, predictions, an
interview, a travel blog) are new. `eng1-workbook-01.json` follows the class
workbook's exercise styles: read and circle, word-box cloze, "read and correct
the word in bold" (typed), and yes/no judgements on comparatives. Mark the word
to correct in **bold**: the renderer escapes HTML, so `<u>` would show as text.

Where the module's own answer key is doubtful, leave the point out rather than
copy it. For example, its key calls "bagai kapas dibanting angin" personifikasi,
though "bagai" makes it a perumpamaan.

## 3. Writing rules

- **Ids:** `amq6-sun-0001…` for Basa Sunda, `amq6-pai-0001…` for PAI,
  `amq6-bi-0001…` for Bahasa Indonesia, `amq6-arb-0001…` for Bahasa Arab,
  `amq6-eng-0001…` for English, `amq6-pjk-0001…` for PJOK,
  `amq6-ipa-0001…` for IPAS, `amq6-mtk-0001…` for Matematika,
  `amq6-pkn-0001…` for PKN;
  stimuli `amq6-stim-001…`. Ids are unique across every exam in the app.
- **Batch files:** `sunda1-<strand>-NN.json`, `pai1-<strand>-NN.json`,
  `bi1-<strand>-NN.json`, `arab1-<strand>-NN.json`, and so on (`mtk1-`, `pkn1-`).
- **Matematika** uses `isian` for most computed answers: a number with its
  `unit` (`cm`, `cm²`, `rupiah`, `menit`) or a `time`. Decimals in keys use the
  Indonesian comma (`"33,8"`). Numbers and stories are new; the module's worked
  examples only set the style.
- **Bahasa Arab** items are asked in Indonesian, with the Arabic (fully
  vowelled for numbers and times) in a paragraph of its own. Month names are
  written without harakat, as the loanwords vary.
- **Bahasa Indonesia** letters, stories and travel notes used as stimuli are
  written new, with invented schools and people.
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
- Mix about 60% `pg`, 15% `pgk_multi`, 10% `pgk_kategori`, 15% `isian`;
  difficulty about 30% mudah, 50% sedang, 20% sulit.
- Options are shuffled: no "semua benar" or "A dan C".

## 4. Short typed answers (isian)

The school's own tests are full of isian. This exam uses the `isian` type
(format in `docs/EXAMS.md`), one batch per subject: `<subject>1-isian-NN.json`.
**Nothing is ever typed in Arabic or aksara:** the script is shown, and the child
types digits, a clock time (`clock12`) or a Latin word. List every spelling you
accept, and put near misses that must stay wrong in `reject`. Use it only where
the answers form a closed set:

- **Bahasa Indonesia:**
  - nama majas;
  - one-word meanings of ungkapan (buah tangan → oleh-oleh, meja hijau → pengadilan);
  - closed antonim pairs (ramai → sepi, panas → dingin);
  - names of story elements (tokoh, latar);
  - names of the parts of a surat or pidato;
  - metode pidato (a `set` answer with `need`, from the book's closed list of four).
- **PAI:** names of Allah and surah names, with `translit: true`
  (Al-Ikhlas = Al-iklas); counts such as 33 kali or 9 Zulhijjah.
- **Basa Sunda:** reading aksara → Latin.
- **Bahasa Arab:** Arabic number, month or time → digits.

These stay `pg`/`pgk`:
- open sinonim (the teacher accepts many words);
- phrase meanings;
- open lists such as "macam-macam pidato" by medium or occasion;
- rewriting kalimat langsung ↔ tak langsung;
- anything that must be typed in Arabic script or aksara.

## 5. Adding a batch

```bash
npm run bank:validate
npm run bank:sync
npm run bank:stats -- --ujian sdit-amq-6
```
