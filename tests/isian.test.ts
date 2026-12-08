import { describe, expect, it } from 'vitest';
import {
  foldTranslit,
  gradeIsian,
  isianKeyText,
  isianSpecIssues,
  parseNumber,
  parseTime,
  type IsianSpec,
} from '../src/domain/isian';
import { bankQuestionSchema, splitQuestion } from '../src/domain/question';
import { scoreItem } from '../src/domain/scoring';

const ok = (spec: IsianSpec, typed: string, unit?: string) => gradeIsian(spec, typed, { unit }).isCorrect;

describe('Indonesian numbers', () => {
  const value = (text: string) => {
    const parsed = parseNumber(text);
    return parsed ? Number(parsed.value.n) / Number(parsed.value.d) : null;
  };

  it.each([
    ['4608', 4608],
    ['4.608', 4608],
    ['4 608', 4608],
    ['1.250.000', 1250000],
    ['0,625', 0.625],
    ['0.625', 0.625],
    ['1.5', 1.5],
    ['12,50', 12.5],
    ['1.234,5', 1234.5],
    ['-3', -3],
    ['5/12', 5 / 12],
    ['1 1/2', 1.5],
    ['٢٥', 25],
  ])('reads %s', (text, expected) => {
    expect(value(text)).toBeCloseTo(expected, 9);
  });

  it.each(['4,608,1', '1,2,3', '12.34.5', 'dua', '', '5/0', '1..2'])('refuses %s', (text) => {
    expect(parseNumber(text)).toBeNull();
  });
});

describe('isian number answers', () => {
  const mL: IsianSpec = { mode: 'number', value: '625' };

  it('accepts the number with or without its unit', () => {
    for (const typed of ['625', ' 625 ', '625 mL', '625ml', '625 ML', '625,0', '625.']) {
      expect(ok(mL, typed, 'mL'), typed).toBe(true);
    }
  });

  it('refuses a wrong number or another unit', () => {
    expect(ok(mL, '652', 'mL')).toBe(false);
    expect(ok(mL, '625 L', 'mL')).toBe(false);
    expect(ok(mL, '0,625 L', 'mL')).toBe(false);
  });

  it('reads 4.608 as Indonesian thousands, and gives 4,608 its English reading too', () => {
    const vol: IsianSpec = { mode: 'number', value: '4608' };
    expect(ok(vol, '4.608 cm3', 'cm3')).toBe(true);
    expect(ok(vol, '4608 cm³', 'cm3')).toBe(true);
    expect(ok(vol, '4,608')).toBe(true);
    expect(ok(vol, '4,6')).toBe(false);
    expect(ok(vol, '46,08')).toBe(false);
  });

  it('reads the forms an Arabic lesson produces', () => {
    // أجب هذه الأسئلة بكتابة أعدادها: the book writes Arabic-Indic digits.
    const big: IsianSpec = { mode: 'number', value: '118000' };
    for (const typed of ['118000', '118.000', '١١٨٠٠٠', '١١٨٬٠٠٠', '118,000']) {
      expect(ok(big, typed), typed).toBe(true);
    }
    // The English reading applies to the exact grouping pattern only.
    expect(ok({ mode: 'number', value: '15' }, '15,000')).toBe(true);
    expect(ok({ mode: 'number', value: '2.5' }, '2,500')).toBe(true);
    expect(ok({ mode: 'number', value: '2500' }, '2,5')).toBe(false);
    expect(ok({ mode: 'number', value: '1.5' }, '١٫٥')).toBe(true);
  });

  it('takes rupiah before or after the amount', () => {
    const change: IsianSpec = { mode: 'number', value: '40000' };
    for (const typed of ['40.000', 'Rp 40.000', 'Rp40.000', 'rp. 40.000', '40.000 rupiah', 'Rp 40.000,-', '40000 Rp']) {
      expect(ok(change, typed, 'rupiah'), typed).toBe(true);
    }
    expect(ok(change, 'Rp 4.000', 'rupiah')).toBe(false);
  });

  it('compares fractions exactly and can demand lowest terms', () => {
    const any: IsianSpec = { mode: 'number', value: '5/12' };
    expect(ok(any, '10/24')).toBe(true);
    expect(ok(any, '0,4167')).toBe(false);
    const simplest: IsianSpec = { mode: 'number', value: '5/12', simplest: true };
    expect(ok(simplest, '5/12')).toBe(true);
    expect(ok(simplest, '10/24')).toBe(false);
    const half: IsianSpec = { mode: 'number', value: '3/2', simplest: true };
    expect(ok(half, '1 1/2')).toBe(true);
    expect(ok(half, '1,5')).toBe(false);
    expect(ok(half, '1 2/4')).toBe(false);
  });
});

describe('isian time answers', () => {
  it('reads common ways of writing a time', () => {
    for (const typed of ['3.30', '03:30', '3,30', 'pukul 3.30', 'Pkl. 03.30 WIB', 'jam 3:30']) {
      expect(parseTime(typed), typed).toBe(210);
    }
    expect(parseTime('7')).toBe(420);
    expect(parseTime('25.00')).toBeNull();
    expect(parseTime('3.75')).toBeNull();
  });

  it('takes 14.45 and 02.45 for الساعة الثالثة إلا الربع نهارا with clock12', () => {
    const spec: IsianSpec = { mode: 'time', value: '14:45', clock12: true };
    expect(ok(spec, '14.45')).toBe(true);
    expect(ok(spec, '2.45')).toBe(true);
    expect(ok(spec, '3.45')).toBe(false);
  });

  it('takes the afternoon reading only with clock12', () => {
    expect(ok({ mode: 'time', value: '03:30' }, '15.30')).toBe(false);
    expect(ok({ mode: 'time', value: '03:30', clock12: true }, '15.30')).toBe(true);
    expect(ok({ mode: 'time', value: '03:30', clock12: true }, '4.30')).toBe(false);
  });
});

describe('isian text answers', () => {
  it('ignores case, spaces, punctuation and a leading honorific', () => {
    const spec: IsianSpec = { mode: 'text', accepted: ['Rahmat'] };
    for (const typed of ['Rahmat', 'rahmat', ' RAHMAT. ', 'Pak Rahmat', 'si rahmat']) {
      expect(ok(spec, typed), typed).toBe(true);
    }
  });

  it('has no fuzzy matching: one letter off is wrong', () => {
    const spec: IsianSpec = { mode: 'text', accepted: ['Rahmat'] };
    expect(ok(spec, 'Rahman')).toBe(false);
    expect(ok(spec, 'Rahmad')).toBe(false);
  });

  it('never matches a substring', () => {
    const spec: IsianSpec = { mode: 'text', accepted: ['pembiasan'] };
    expect(ok(spec, 'bukan pembiasan')).toBe(false);
    expect(ok(spec, 'pemantulan')).toBe(false);
  });

  it('takes listed synonyms and optional words', () => {
    const spec: IsianSpec = {
      mode: 'text',
      accepted: ['pembiasan', 'refraksi'],
      optionalWords: ['cahaya'],
    };
    expect(ok(spec, 'Refraksi')).toBe(true);
    expect(ok(spec, 'pembiasan cahaya')).toBe(true);
    const majas: IsianSpec = { mode: 'text', accepted: ['personifikasi'], optionalWords: ['majas'] };
    expect(ok(majas, 'Majas personifikasi')).toBe(true);
  });

  it('drops é accents but keeps Arabic letters comparable', () => {
    expect(ok({ mode: 'text', accepted: ['sate'] }, 'saté')).toBe(true);
    // With and without harakat, and ة written as ه.
    expect(ok({ mode: 'text', accepted: ['خَمْسَة'] }, 'خمسه')).toBe(true);
    expect(ok({ mode: 'text', accepted: ['أَرْبَعَة'] }, 'اربعة')).toBe(true);
  });
});

describe('transliteration folding', () => {
  it.each([
    ['Al-Ikhlas', 'Al-iklas'],
    ['Al-Ikhlas', 'Al Ikhlas'],
    ['Al-Ikhlas', 'alikhlas'],
    ['Al-Ikhlas', 'Ikhlas'],
    ['Al-Baqi', "Al-baqi'"],
    ['Al-Baqi', 'Al-Baaqii'],
    ['Ash-Shamad', 'As-Samad'],
    ['Ash-Shamad', 'Assamad'],
    ['Al-Mu’akhkhir', 'Al Muakhir'],
    ['Al-Qawiy', 'Al-Kawi'],
    ['Al-Fatihah', 'Al Fatiha'],
  ])('%s = %s', (a, b) => {
    expect(foldTranslit(a)).toBe(foldTranslit(b));
  });

  it.each([
    ['Al-Qadir', 'Al-Qahhar'],
    ['Al-Qadir', 'Al-Muqtadir'],
    ['Al-Muqaddim', 'Al-Muakhkhir'],
    ['Asia', 'Sia'],
  ])('%s ≠ %s', (a, b) => {
    expect(foldTranslit(a)).not.toBe(foldTranslit(b));
  });

  it('only folds when the item opts in, and honours reject', () => {
    expect(ok({ mode: 'text', accepted: ['Al-Ikhlas'] }, 'Al-iklas')).toBe(false);
    expect(ok({ mode: 'text', accepted: ['Al-Ikhlas'], translit: true }, 'Al-iklas')).toBe(true);
    const spec: IsianSpec = { mode: 'text', accepted: ['Al-Kafi'], translit: true, reject: ['Al-Kahfi'] };
    expect(ok(spec, 'Al Kafi')).toBe(true);
    expect(ok(spec, 'Al-Kahfi')).toBe(false);
  });
});

describe('isian set answers', () => {
  const spec: IsianSpec = { mode: 'set', items: [['Asia'], ['Australia']] };

  it('accepts any order and separator', () => {
    for (const typed of ['Asia dan Australia', 'Australia dan Asia', 'asia, australia', 'Asia & Australia']) {
      expect(ok(spec, typed), typed).toBe(true);
    }
  });

  it('gives partial credit for half and nothing for extras that cancel it out', () => {
    expect(gradeIsian(spec, 'Asia')).toEqual({ points: 0.5, isCorrect: false });
    expect(gradeIsian(spec, 'Asia dan Afrika')).toEqual({ points: 0, isCorrect: false });
    expect(gradeIsian(spec, 'Asia, Australia, Afrika')).toEqual({ points: 0.5, isCorrect: false });
    // The same part typed twice counts once.
    expect(gradeIsian(spec, 'Asia, asia')).toEqual({ points: 0.5, isCorrect: false });
  });

  it('can ask for any N items from a longer list', () => {
    // "Sebutkan 3 macam pidato" from the kinds the book teaches.
    const pidato: IsianSpec = {
      mode: 'set',
      need: 3,
      optionalWords: ['pidato'],
      items: [['impromptu'], ['memoriter', 'menghafal'], ['naskah', 'membaca naskah'], ['ekstemporan']],
    };
    expect(gradeIsian(pidato, 'pidato naskah, memoriter, impromptu')).toEqual({ points: 1, isCorrect: true });
    expect(gradeIsian(pidato, 'naskah, memoriter, impromptu, ekstemporan')).toEqual({ points: 1, isCorrect: true });
    expect(gradeIsian(pidato, 'naskah dan memoriter').points).toBeCloseTo(2 / 3);
    expect(gradeIsian(pidato, 'naskah, memoriter, radio')).toEqual({ points: 1 / 3, isCorrect: false });
    expect(isianKeyText(pidato)).toBe('3 dari: impromptu, memoriter, naskah, ekstemporan');
    expect(isianSpecIssues({ ...pidato, need: 5 })).toHaveLength(1);
  });

  it('follows the exam rule on partial credit', () => {
    const answer = { kind: 'isian' as const, spec };
    const response = { kind: 'isian' as const, text: 'Asia' };
    expect(scoreItem('isian', answer, response).points).toBe(0.5);
    expect(scoreItem('isian', answer, response, { partialCredit: false, wrongPenalty: 0.25 }).points).toBe(0);
  });
});

describe('grading never throws', () => {
  it('survives junk input', () => {
    const specs: IsianSpec[] = [
      { mode: 'number', value: '625' },
      { mode: 'time', value: '03:30' },
      { mode: 'text', accepted: ['x'] },
      { mode: 'set', items: [['a'], ['b']] },
    ];
    for (const spec of specs) {
      for (const typed of ['', '   ', '\u0000', '9'.repeat(500), '/', '-', '1/0', null as unknown as string]) {
        expect(() => gradeIsian(spec, typed)).not.toThrow();
      }
    }
  });

  it('gives a wrong answer no penalty, unlike pg', () => {
    const answer = { kind: 'isian' as const, spec: { mode: 'number' as const, value: '5' } };
    const score = scoreItem('isian', answer, { kind: 'isian', text: '6' }, { partialCredit: true, wrongPenalty: 0.25 });
    expect(score.points).toBe(0);
  });
});

describe('isian in a bank file', () => {
  const base = {
    id: 'mtk-isian-1',
    subject: 'matematika',
    domain: 'bilangan',
    competency: 'menerapkan',
    difficulty: 'sedang',
    type: 'isian',
    stem: 'Isi setiap gelas adalah ....',
    explanation: 'Sisa sirop 3.750 mL dibagi 6 gelas.',
  };

  it('accepts a well-formed item and stores body and key apart', () => {
    const q = bankQuestionSchema.parse({ ...base, unit: 'mL', answer: { mode: 'number', value: '625' } });
    expect(splitQuestion(q)).toEqual({
      body: { kind: 'isian', unit: 'mL', input: 'decimal' },
      answer: { kind: 'isian', spec: { mode: 'number', value: '625' } },
    });
  });

  it('refuses broken items', () => {
    const bad = [
      { ...base, answer: 'A' },
      { ...base, answer: { mode: 'number', value: 'enam' } },
      { ...base, answer: { mode: 'number', value: '10/24', simplest: true } },
      { ...base, unit: 'mL', answer: { mode: 'text', accepted: ['x'] } },
      { ...base, answer: { mode: 'number', value: '1' }, choices: [{ id: 'a', text: '1' }] },
      { ...base, answer: { mode: 'set', items: [['Asia'], ['asia']] } },
      { ...base, answer: { mode: 'text', accepted: ['a'], reject: ['A'] } },
    ];
    for (const q of bad) expect(bankQuestionSchema.safeParse(q).success, JSON.stringify(q.answer)).toBe(false);
  });

  it('refuses a unit on a choice item', () => {
    const pg = {
      ...base,
      type: 'pg',
      unit: 'mL',
      choices: [
        { id: 'a', text: '1' },
        { id: 'b', text: '2' },
        { id: 'c', text: '3' },
      ],
      answer: 'a',
    };
    expect(bankQuestionSchema.safeParse(pg).success).toBe(false);
  });

  it('describes the key for the review page', () => {
    expect(isianKeyText({ mode: 'number', value: '625' }, 'mL')).toBe('625 mL');
    expect(isianKeyText({ mode: 'time', value: '03:30' })).toBe('03.30');
    expect(isianKeyText({ mode: 'set', items: [['Asia'], ['Australia', 'Benua Australia']] })).toBe('Asia, Australia');
    expect(isianSpecIssues({ mode: 'time', value: '25:00' })).toHaveLength(1);
  });
});

describe('answers written in context', () => {
  it('lets a student repeat words from the question', () => {
    const spec: IsianSpec = { mode: 'text', accepted: ['perihal', 'hal'] };
    const stem = 'Bagian surat resmi yang berisi pokok surat secara singkat disebut ....';
    for (const typed of ['perihal surat', 'hal surat', 'perihal surat resmi', 'perihal']) {
      expect(gradeIsian(spec, typed, { stem }).isCorrect, typed).toBe(true);
    }
    // Question words alone, or a wrong word beside them, are still wrong.
    for (const typed of ['surat resmi', 'pokok surat', 'isi surat']) {
      expect(gradeIsian(spec, typed, { stem }).isCorrect, typed).toBe(false);
    }
  });

  it('never treats the word being asked about as an echo', () => {
    const spec: IsianSpec = { mode: 'text', accepted: ['rendah', 'pendek'] };
    const stem = 'Antonim kata *tinggi* pada kalimat tersebut adalah ....';
    expect(gradeIsian(spec, 'rendah', { stem }).isCorrect).toBe(true);
    expect(gradeIsian(spec, 'antonim kata rendah', { stem }).isCorrect).toBe(true);
    expect(gradeIsian(spec, 'tinggi rendah', { stem }).isCorrect).toBe(false);
  });

  it('keeps words that belong to the key', () => {
    const spec: IsianSpec = { mode: 'text', accepted: ['kepala surat'] };
    const stem = 'Bagian surat yang memuat nama dan alamat instansi disebut ....';
    expect(gradeIsian(spec, 'kepala surat', { stem }).isCorrect).toBe(true);
    expect(gradeIsian(spec, 'kepala', { stem }).isCorrect).toBe(false);
  });

  it('drops question words from each part of a list', () => {
    const spec: IsianSpec = { mode: 'set', need: 2, items: [['naskah'], ['memoriter'], ['impromptu']] };
    const stem = 'Sebutkan 2 metode pidato!';
    expect(gradeIsian(spec, 'metode naskah dan metode memoriter', { stem }).isCorrect).toBe(true);
  });

  it('finds the one number inside a sentence', () => {
    const spec: IsianSpec = { mode: 'number', value: '10' };
    const stem = 'Maryam berkata:\n\nوُلِدْتُ فِي الْيَوْمِ الْعَاشِرِ مِنْ مارس\n\nMaryam lahir pada tanggal berapa?';
    for (const typed of ['maryam lahir pada tanggal 10 bulan maret', 'tanggal 10', '10 Maret']) {
      expect(gradeIsian(spec, typed, { stem }).isCorrect, typed).toBe(true);
    }
    // Two numbers are ambiguous, and a wrong one is wrong.
    for (const typed of ['tanggal 11', 'bukan 9 tapi 10', '10 maret 2015']) {
      expect(gradeIsian(spec, typed, { stem }).isCorrect, typed).toBe(false);
    }
  });

  it('keeps a different unit inside a sentence wrong', () => {
    const spec: IsianSpec = { mode: 'number', value: '625' };
    expect(gradeIsian(spec, 'isi tiap gelas 625 mL', { unit: 'mL' }).isCorrect).toBe(true);
    expect(gradeIsian(spec, 'isi tiap gelas 625 L', { unit: 'mL' }).isCorrect).toBe(false);
    expect(gradeIsian(spec, 'isinya 625 gelas', { unit: 'mL' }).isCorrect).toBe(true);
    const money: IsianSpec = { mode: 'number', value: '40000' };
    expect(gradeIsian(money, 'kembaliannya Rp 40.000', { unit: 'rupiah' }).isCorrect).toBe(true);
  });

  it('finds the one clock time inside a sentence', () => {
    const spec: IsianSpec = { mode: 'time', value: '14:45', clock12: true };
    expect(gradeIsian(spec, 'jam tiga kurang seperempat yaitu 14.45').isCorrect).toBe(true);
    expect(gradeIsian(spec, 'antara 14.30 dan 14.45').isCorrect).toBe(false);
  });
});

describe('more ways children write a right answer', () => {
  it('folds the pesantren o for a in transliterated names, without mixing names up', () => {
    const shamad: IsianSpec = { mode: 'text', accepted: ['Ash-Shamad', 'As-Samad'], translit: true };
    for (const typed of ['Assomad', 'Ash Shomad', 'as-somad']) expect(ok(shamad, typed), typed).toBe(true);
    const muqaddim: IsianSpec = {
      mode: 'text',
      accepted: ['Al-Muqaddim'],
      translit: true,
      reject: ['Al-Muqtadir', "Al-Mu'akhkhir"],
    };
    expect(ok(muqaddim, 'Muqoddim')).toBe(true);
    expect(ok(muqaddim, 'Al-Muqtadir')).toBe(false);
    expect(ok({ mode: 'text', accepted: ['Al-Qadir'], translit: true }, 'Al-Qodir')).toBe(true);
    expect(ok({ mode: 'text', accepted: ['Al-Qadir'], translit: true }, 'Al-Qohhar')).toBe(false);
    // Without translit, o and a stay different.
    expect(ok({ mode: 'text', accepted: ['sakola'] }, 'sakolo')).toBe(false);
  });

  it('reads the answer after "artinya / adalah / yaitu"', () => {
    const spec: IsianSpec = { mode: 'text', accepted: ['anak'] };
    const stem = 'Tuliskan arti ungkapan **buah hati**.';
    for (const typed of ['buah hati artinya anak', 'jawabannya adalah anak', 'yaitu anak']) {
      expect(gradeIsian(spec, typed, { stem }).isCorrect, typed).toBe(true);
    }
    for (const typed of ['buah hati artinya kekasih', 'anak artinya kekasih']) {
      expect(gradeIsian(spec, typed, { stem }).isCorrect, typed).toBe(false);
    }
  });

  it('accepts two answers joined by "atau" only when both are right', () => {
    const spec: IsianSpec = {
      mode: 'text',
      accepted: ['asosiasi', 'perumpamaan', 'simile'],
      optionalWords: ['majas'],
    };
    expect(ok(spec, 'majas asosiasi atau perumpamaan')).toBe(true);
    expect(ok(spec, 'simile / perumpamaan')).toBe(true);
    expect(ok(spec, 'perumpamaan atau metafora')).toBe(false);
    expect(ok(spec, 'metafora atau')).toBe(false);
  });

  it('a rejected name stays wrong even beside a right one', () => {
    const spec: IsianSpec = { mode: 'text', accepted: ['Al-Ikhlas'], translit: true, reject: ['Al-Falaq'] };
    expect(ok(spec, 'Al-Ikhlas atau Al-Falaq')).toBe(false);
  });

  it('ignores spaces and hyphens inside an answer', () => {
    expect(ok({ mode: 'text', accepted: ['sakola'] }, 'sa-ko-la')).toBe(true);
    expect(ok({ mode: 'text', accepted: ['oleh-oleh'] }, 'oleh oleh')).toBe(true);
    expect(ok({ mode: 'text', accepted: ['kesatu'] }, 'ke satu')).toBe(true);
    expect(ok({ mode: 'text', accepted: ['sakola'] }, 'sa-ku-la')).toBe(false);
  });

  it('reads digits with ribu, juta or miliar, but not numbers in words', () => {
    expect(ok({ mode: 'number', value: '15000' }, '15 ribu')).toBe(true);
    expect(ok({ mode: 'number', value: '15000' }, '15rb')).toBe(true);
    expect(ok({ mode: 'number', value: '1500000' }, '1,5 juta')).toBe(true);
    expect(ok({ mode: 'number', value: '40000' }, 'Rp 40 ribu', 'rupiah')).toBe(true);
    expect(gradeIsian({ mode: 'number', value: '40000' }, 'kembaliannya 40 ribu rupiah', { unit: 'rupiah' }).isCorrect).toBe(true);
    expect(ok({ mode: 'number', value: '1500' }, '15 ribu')).toBe(false);
    expect(ok({ mode: 'number', value: '15000' }, 'lima belas ribu')).toBe(false);
  });

  it('reads a list after "adalah"', () => {
    const spec: IsianSpec = { mode: 'set', need: 2, items: [['naskah'], ['memoriter'], ['impromptu']] };
    expect(gradeIsian(spec, 'metodenya adalah naskah dan memoriter').isCorrect).toBe(true);
  });
});
