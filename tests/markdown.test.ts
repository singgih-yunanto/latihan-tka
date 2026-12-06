import { describe, expect, it } from 'vitest';
import { renderRichText } from '@/lib/markdown';

describe('renderRichText', () => {
  it('marks a paragraph that opens with Arabic as right to left', () => {
    const html = renderRichText('Perhatikan doa berikut.\n\nاَللّٰهُمَّ بَارِكْ لَنَا\n\nDoa tersebut dibaca ....');
    expect(html).toBe(
      '<p>Perhatikan doa berikut.</p><p dir="rtl">اَللّٰهُمَّ بَارِكْ لَنَا</p><p>Doa tersebut dibaca ....</p>',
    );
  });

  it('leaves Latin and aksara Sunda paragraphs without a direction', () => {
    expect(renderRichText('Aksara ᮊ mirip jeung ....')).toBe('<p>Aksara ᮊ mirip jeung ....</p>');
    expect(renderRichText('ᮞᮊᮧᮜ')).toBe('<p>ᮞᮊᮧᮜ</p>');
  });

  it('keeps Arabic inside a Latin sentence left to right', () => {
    expect(renderRichText('Lafal اَلصَّمَدُ dibaca Ash-Shamad.')).toBe('<p>Lafal اَلصَّمَدُ dibaca Ash-Shamad.</p>');
  });
});
