import { describe, expect, it } from 'vitest';
import { countText, detectEncoding, inspectUnicodeInput, krutiToUnicode, unicodeToKruti } from '../convert';
import { KD_FULL_CONSONANTS, KD_HALF_CONSONANTS, KD_HALF_CONJUNCTS, KD_LIGATURES, UNICODE_FULL } from '../tables';

const nfc = (text: string) => text.normalize('NFC');

/** Kruti Dev spellings as typists write them, with their Unicode text. */
const KNOWN: ReadonlyArray<readonly [string, string]> = [
  ['fdrkc', 'किताब'], ['fo|ky;', 'विद्यालय'], ["izf'k{k.k", 'प्रशिक्षण'], ['Lrzh', 'स्त्री'], ['ifjokj', 'परिवार'],
  ['vkbZ', 'आई'], ['/keZ', 'धर्म'], ['dk;Z', 'कार्य'], ['deZpkjh', 'कर्मचारी'], ['lw;Z', 'सूर्य'], ['jk"Vª', 'राष्ट्र'],
  ['fgUnh', 'हिन्दी'], ['fganh', 'हिंदी'], ["vk'khokZn", 'आशीर्वाद'], ['dhfrZ', 'कीर्ति'], ['Hkkjr', 'भारत'],
  ['ueLrs', 'नमस्ते'], ['eSa', 'मैं'], ['gS', 'है'], ['gSa', 'हैं'], ['esa', 'में'], ['vkSj', 'और'], [';g', 'यह'],
  ['og', 'वह'], ['fd', 'कि'], ['dk;kZy;', 'कार्यालय'], ['ljdkj', 'सरकार'], ['ftyk', 'जिला'], ['U;k;ky;', 'न्यायालय'],
  ['vkosnu', 'आवेदन'], ['izek.k', 'प्रमाण'], ['i=', 'पत्र'], ['Nk=', 'छात्र'], ['f=Hkqt', 'त्रिभुज'], ['—i;k', 'कृपया'],
  ['ân;', 'हृदय'], ['fpà', 'चिह्न'], ['mÙkj', 'उत्तर'], ['d{kk', 'कक्षा'], ['ikap', 'पांच'], ['nq%[k', 'दुःख'],
  ['vr%', 'अतः'], ['jke', 'राम'], ['xzke', 'ग्राम'], ['Øe', 'क्रम'], ["ns'k", 'देश'], ["n'kZu", 'दर्शन'],
  ['iw.kZ', 'पूर्ण'], ['fuekZ.k', 'निर्माण'], ['fLFkfr', 'स्थिति'], ["f'k{kk", 'शिक्षा'], ['fØ;k', 'क्रिया'],
  ['ijh{kk', 'परीक्षा'], ['ckaXyk', 'बांग्ला'], ['A', '।'], ['jktLFkku', 'राजस्थान'], ['xqtjkr', 'गुजरात'],
  ['egkjk"Vª', 'महाराष्ट्र'], ['vè;k;', 'अध्याय'], ['O;fDr', 'व्यक्ति'], ['Lokxr', 'स्वागत'], ['/kU;okn', 'धन्यवाद'],
  ["bZ'oj", 'ईश्वर'], ["fo'okl", 'विश्वास'], ['Kku', 'ज्ञान'], ['Jfed', 'श्रमिक'], ['}kjk', 'द्वारा'],
  ["mís';", 'उद्देश्य'], ['xksfoan', 'गोविंद'], ['fu/kkZfjr', 'निर्धारित'], ['vkfFkZd', 'आर्थिक'], ['fdZ', 'र्कि'],
  ['vkt', 'आज'], ['dy', 'कल'], ['vkSj Hkh', 'और भी'], ['ikuh', 'पानी'], ['iqLrd', 'पुस्तक'], ['fp=', 'चित्र'],
  ['ifj{k.k', 'परिक्षण'], ['xq#', 'गुरु'], ['#i;s', 'रुपये'], [':i', 'रूप'], ['_f"k', 'ऋषि'], [',d', 'एक'],
  [',sfrgkfld', 'ऐतिहासिक'], ['vks', 'ओ'], ['vkS', 'औ'], ['m|ksx', 'उद्योग'], ['vkW', 'ऑ'],
];

describe('Kruti Dev → Unicode: words as typists write them', () => {
  for (const [kruti, unicode] of KNOWN) {
    it(`${kruti} → ${unicode}`, () => expect(krutiToUnicode(kruti)).toBe(nfc(unicode)));
  }
});

describe('Unicode → Kruti Dev: round trip of known words', () => {
  for (const [, unicode] of KNOWN) {
    it(`${unicode} survives Unicode → Kruti → Unicode`, () => {
      const kruti = unicodeToKruti(unicode);
      expect(kruti).not.toMatch(/[\u0900-\u097F]/u);
      expect(krutiToUnicode(kruti)).toBe(nfc(unicode));
    });
  }

  it('writes the typewriter order: short i before its cluster, reph after its syllable', () => {
    expect(unicodeToKruti('कि')).toBe('fd');
    expect(unicodeToKruti('किताब')).toBe('fdrkc');
    expect(unicodeToKruti('कर्म')).toBe('deZ');
    expect(unicodeToKruti('कार्य')).toBe('dk;Z');
    expect(unicodeToKruti('धर्म')).toBe('/keZ');
    expect(unicodeToKruti('कीर्ति')).toBe('dhfrZ');
    expect(unicodeToKruti('आर्थिक')).toBe('vkfFkZd');
    expect(unicodeToKruti('हिंदी')).toBe('fganh');
    expect(unicodeToKruti('भारत')).toBe('Hkkjr');
    expect(unicodeToKruti('प्रमाण')).toBe('izek.k');
    expect(unicodeToKruti('राष्ट्र')).toBe('jk"Vª');
  });
});

const SIGNS = ['ा', 'ि', 'ी', 'ु', 'ू', 'ृ', 'े', 'ै', 'ो', 'ौ', 'ं', 'ँ', 'ः'];
const CONSONANTS = Object.keys(UNICODE_FULL);

describe('every consonant with every vowel sign (Unicode → Kruti → Unicode)', () => {
  for (const consonant of CONSONANTS) {
    for (const sign of SIGNS) {
      const syllable = consonant + sign;
      it(syllable, () => {
        const kruti = unicodeToKruti(syllable);
        expect(kruti).not.toMatch(/[\u0900-\u097F]/u);
        expect(krutiToUnicode(kruti)).toBe(nfc(syllable));
      });
    }
  }
});

const KRUTI_SIGNS: ReadonlyArray<readonly [string, string]> = [
  ['k', 'ा'], ['h', 'ी'], ['q', 'ु'], ['w', 'ू'], ['s', 'े'], ['S', 'ै'], ['ks', 'ो'], ['kS', 'ौ'], ['a', 'ं'], ['¡', 'ँ'],
];

describe('every Kruti Dev consonant glyph with every sign (Kruti → Unicode)', () => {
  const consonants: Array<readonly [string, string]> = [
    ...KD_FULL_CONSONANTS,
    ...KD_HALF_CONSONANTS.filter(([glyph]) => !'‘’“”'.includes(glyph)).map(([glyph, letter]) => [`${glyph}k`, letter] as const),
  ];
  for (const [glyph, letter] of consonants) {
    it(`f${glyph} → ${letter}ि`, () => expect(krutiToUnicode(`f${glyph}`)).toBe(nfc(`${letter}ि`)));
    for (const [sign, matra] of KRUTI_SIGNS) {
      // A full glyph followed by "k" is ा; a half glyph's own "k" completes it first.
      it(`${glyph}${sign} → ${letter}${matra}`, () => expect(krutiToUnicode(glyph + sign)).toBe(nfc(letter + matra)));
    }
  }
});

describe('conjunct and ligature glyphs', () => {
  for (const [glyph, unicode] of KD_LIGATURES) {
    if (unicode.startsWith('\u094D')) continue; // second halves need a consonant before them
    it(`${glyph} → ${unicode}`, () => expect(krutiToUnicode(glyph)).toBe(nfc(unicode)));
  }
  for (const [glyph, conjunct] of KD_HALF_CONJUNCTS) {
    it(`${glyph}k → ${conjunct}`, () => expect(krutiToUnicode(`${glyph}k`)).toBe(nfc(conjunct)));
  }
  it('rakar under a consonant', () => {
    expect(krutiToUnicode('xz')).toBe('ग्र');
    expect(krutiToUnicode('Vª')).toBe('ट्र');
    expect(krutiToUnicode('Mª')).toBe('ड्र');
  });
  it('short i before a conjunct', () => {
    expect(krutiToUnicode('fLFk')).toBe('स्थि');
    expect(krutiToUnicode('fi=')).toBe(nfc('पित्र'));
    expect(krutiToUnicode('fØ')).toBe('क्रि');
  });
});

describe('nukta, numbers, punctuation and other text', () => {
  it('nukta letters', () => {
    expect(krutiToUnicode('t+:jh')).toBe(nfc('ज़रूरी'));
    expect(krutiToUnicode('[+kcj')).toBe(nfc('ख़बर'));
    expect(krutiToUnicode('Q+ksu')).toBe(nfc('फ़ोन'));
    for (const word of ['ज़रूरी', 'ख़बर', 'फ़ोन', 'ग़लत', 'सड़क', 'पढ़ाई']) expect(krutiToUnicode(unicodeToKruti(word))).toBe(nfc(word));
  });
  it('digits', () => {
    expect(krutiToUnicode('2026')).toBe('2026');
    expect(unicodeToKruti('१२३')).toBe('ƒ„…');
    expect(krutiToUnicode('ƒ„…')).toBe('१२३');
    expect(unicodeToKruti('2026')).toBe('2026');
  });
  it('punctuation', () => {
    expect(krutiToUnicode('jke] ')).toBe('राम, ');
    expect(unicodeToKruti('राम, श्याम।')).toBe("jke] ';keA");
    expect(krutiToUnicode("jke] ';keA")).toBe('राम, श्याम।');
    expect(krutiToUnicode('D;k\\')).toBe('क्या?');
    expect(unicodeToKruti('क्या?')).toBe('D;k\\');
    expect(krutiToUnicode('AA')).toBe('॥');
  });
  it('visarga after a letter, colon elsewhere', () => {
    expect(krutiToUnicode('nq%[k')).toBe('दुःख');
    expect(krutiToUnicode('le;% 10%30')).toBe('समयः 10:30');
  });
  it('keeps line breaks and normalises Windows line endings', () => {
    expect(krutiToUnicode('jke\r\nlhrk')).toBe('राम\nसीता');
    expect(unicodeToKruti('राम\r\nसीता')).toBe('jke\nlhrk');
  });
  it('flags English letters that would turn into Hindi in the Kruti Dev font', () => {
    const report = inspectUnicodeInput('Hello भारत');
    expect(report.unsupported).toEqual(['H', 'e', 'l', 'o']);
  });
  it('empty input', () => {
    expect(krutiToUnicode('')).toBe('');
    expect(unicodeToKruti('')).toBe('');
  });
});

/** Original paragraphs (CC0, SparowTyping). */
const PARAGRAPHS = [
  'सरकारी कार्यालयों में फाइलों का समय पर निपटारा जनता के विश्वास के लिए बहुत आवश्यक है। जब किसी नागरिक का आवेदन लंबे समय तक लंबित रहता है, तो उसे बार-बार कार्यालय के चक्कर लगाने पड़ते हैं।',
  'न्यायालय में किसी भी मामले की सुनवाई के समय सभी पक्षों को अपनी बात रखने का पूरा अवसर दिया जाता है। न्याय का मूल सिद्धांत यह है कि किसी व्यक्ति को उसका पक्ष सुने बिना दंडित नहीं किया जाना चाहिए।',
  'पर्यावरण संरक्षण आज की सबसे बड़ी आवश्यकता बन गया है। बढ़ते प्रदूषण, वनों की कटाई और जलवायु परिवर्तन ने मानव जीवन के सामने गंभीर चुनौतियां खड़ी कर दी हैं।',
  'भारतीय संविधान ने प्रत्येक नागरिक को कुछ मौलिक अधिकार दिए हैं, जिनमें समानता का अधिकार, स्वतंत्रता का अधिकार और शिक्षा का अधिकार प्रमुख हैं। राष्ट्रीय ध्वज का सम्मान करना हमारा कर्तव्य है।',
  'परीक्षा की तैयारी करते समय एक निश्चित समय सारणी बनाना बहुत उपयोगी होता है। प्रतिदिन थोड़ा-थोड़ा पढ़ना, पुराने प्रश्न पत्रों का अभ्यास करना और अपनी गलतियों पर ध्यान देना सफलता की कुंजी है।',
  'कृषि भारत की अर्थव्यवस्था की रीढ़ है। आधुनिक बीज, मिट्टी की जांच, उचित सिंचाई और फसल बीमा जैसी सुविधाओं से किसानों की आय बढ़ाई जा सकती है। श्रमिकों और उद्योगों का विकास भी उतना ही ज़रूरी है।',
];

describe('long paragraphs round-trip exactly', () => {
  for (const paragraph of PARAGRAPHS) {
    it(paragraph.slice(0, 30), () => expect(krutiToUnicode(unicodeToKruti(paragraph))).toBe(nfc(paragraph)));
  }
});

describe('helpers', () => {
  it('detects which side the text came from', () => {
    expect(detectEncoding('')).toBe('empty');
    expect(detectEncoding('भारत')).toBe('unicode');
    expect(detectEncoding('Hkkjr ,d ns\'k gS')).toBe('kruti');
  });
  it('counts characters and words', () => {
    expect(countText('राम श्याम')).toEqual({ characters: 9, words: 2 });
    expect(countText('  ')).toEqual({ characters: 2, words: 0 });
  });
});

describe('review fixes', () => {
  it('ह्र converts without a doubled virama, with and without short i', () => {
    for (const word of ['ह्रास', 'ह्रि', 'ह्रस्व']) {
      const kruti = unicodeToKruti(word);
      expect(krutiToUnicode(kruti), kruti).toBe(nfc(word));
    }
    expect(krutiToUnicode('\u00BAzkl')).toBe('ह्रास');
  });

  it('a nukta on a half-and-bar letter keeps the bar when ए or ऐ follows', () => {
    for (const consonant of ['ख', 'घ', 'ण', 'थ', 'ध', 'भ', 'श']) {
      for (const sign of ['े', 'ै', 'ा', 'ो']) {
        const word = nfc(consonant + '\u093C' + sign + 'र');
        expect(krutiToUnicode(unicodeToKruti(word)), word).toBe(word);
      }
    }
    expect(krutiToUnicode('[+kSj')).toBe(nfc('ख़ैर'));
    expect(krutiToUnicode('[+ksek')).toBe(nfc('ख़ेमा'));
  });

  it('reports a colon after a Hindi letter, an eyelash reph and letters Kruti Dev cannot show', () => {
    expect(inspectUnicodeInput('उदाहरण: राम').lossy).toContain(':');
    expect(inspectUnicodeInput('समय: 10').lossy).toContain(':');
    expect(inspectUnicodeInput('time: 10').lossy).not.toContain(':');
    expect(inspectUnicodeInput('र्\u200Dया').lossy.length).toBeGreaterThan(0);
    expect(inspectUnicodeInput('ऩ').unsupported).toContain('ऩ');
  });
});
