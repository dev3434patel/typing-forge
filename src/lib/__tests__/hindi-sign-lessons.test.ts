import { beforeEach, describe, expect, it } from 'vitest';
import { CONTENT_PACKS, displayUnit, getContentPack, graphemes, learningUnits, splitSigns } from '../content-packs';
import {
  generateKeybrLesson, getAllCharacterStats, getCharacterHistory, getUnlockedLetters, LEARNING_VERSION,
  recordLearningSession, resetKeybrProgress, summarizeLearningAttempts, type LearningAttempt, type LearningSessionEvidence,
} from '../keybr-engine';

const dimensions = { language: 'hi', layout: 'native', inputMethod: 'keyboard', domain: 'prose' } as const;
const hindi = getContentPack('hi');
const attempt = (expected: string, typed = expected, latencyMs = 300): LearningAttempt => ({
  expected, typed, correct: expected === typed, offsetMs: 1000, latencyMs: expected === typed ? latencyMs : null,
  attributable: true, classification: expected === typed ? 'individual' : 'incorrect',
});
const lesson = (id: number, letters: string[], count = 25): LearningSessionEvidence => ({
  learningVersion: LEARNING_VERSION, sessionId: `hindi-${id}`, completedAt: new Date(Date.UTC(2026, 11, 23, 0, id)).toISOString(),
  elapsedMs: 60_000, dimensions, assessment: true, targetWpm: 35,
  attempts: letters.flatMap(letter => Array.from({ length: count }, () => attempt(letter))),
});

describe('Hindi lessons teach vowel signs', () => {
  beforeEach(() => { localStorage.clear(); resetKeybrProgress(); });

  it('splits a letter into the units that are typed', () => {
    expect(splitSigns('दि')).toEqual(['द', 'ि']);
    expect(splitSigns('त्र')).toEqual(['त', '्', 'र']);
    expect(splitSigns('ढ़ा')).toEqual(['ढ़'.normalize('NFC'), 'ा']);
    expect(displayUnit('ि')).toBe('◌ि');
    expect(displayUnit('द')).toBe('द');
  });

  it('keeps every other language on its existing order', () => {
    for (const pack of CONTENT_PACKS.filter(item => item.id !== 'hi')) {
      expect(pack.learningOrder).toBe(pack.introductionOrder);
      expect(pack.lessonWords).toEqual([]);
      expect(learningUnits(pack, pack.alphabet[0])).toEqual([pack.alphabet[0]]);
    }
  });

  it('introduces ा in the first lesson and covers every unit the words need', () => {
    expect(getUnlockedLetters({ dimensions })).toEqual(['क', 'म', 'न', 'र', 'ा', 'ल']);
    expect(hindi.learningOrder.indexOf('ि')).toBeLessThan(12);
    expect(new Set(hindi.learningOrder)).toEqual(new Set(splitSigns([...hindi.words, ...hindi.lessonWords].join(''))));
  });

  it('has real words for every unit at the moment it is introduced', () => {
    const words = [...new Set([...hindi.words, ...hindi.lessonWords])].map(word => new Set(splitSigns(word)));
    const missing = hindi.learningOrder.filter((unit, index) => {
      const known = new Set(hindi.learningOrder.slice(0, Math.max(6, index + 1)));
      return !words.some(units => units.has(unit) && [...units].every(item => known.has(item)));
    });
    expect(missing).toEqual([]);
  });

  it('writes only well-formed text from known units at every step', () => {
    const real = new Set([...hindi.words, ...hindi.lessonWords]);
    for (let known = 6; known <= hindi.learningOrder.length; known++) {
      const units = hindi.learningOrder.slice(0, known);
      const focus = units[known - 1];
      localStorage.setItem('typingforge:v3:guest:learning', JSON.stringify({ learningVersion: LEARNING_VERSION, owner: 'guest', introduced: { 'hi|native|prose|keyboard': units }, legacyStats: {}, sessions: [], serverVersion: 0 }));
      const { text, focusLetters, generatorVersion, phoneticWordCount } = generateKeybrLesson(60, { dimensions, seed: `step-${known}`, focusLetters: [focus] });
      expect(focusLetters).toEqual([focus]);
      expect(generatorVersion).toBe('forge-signs-v1');
      expect(text).toContain(focus);
      expect(phoneticWordCount, 'only real words').toBe(0);
      expect(text.split(' ').every(word => real.has(word))).toBe(true);
      for (const word of text.split(' ')) {
        expect(splitSigns(word).every(unit => units.includes(unit)), word).toBe(true);
        expect(word, 'a sign needs a letter before it').not.toMatch(/^\p{M}/u);
        expect(word, 'no doubled vowel signs').not.toMatch(/[\u093E-\u094C]{2}|[\u0905-\u0914][\u093E-\u094C]|\u094D$/u);
        expect(graphemes(word, 'hi').join('')).toBe(word);
      }
    }
  });

  it('drills single syllables when a focus from a result has no word yet', () => {
    for (const focus of ['्', 'ञ', 'ँ', 'ऊ']) {
      const { text, focusLetters } = generateKeybrLesson(30, { dimensions, seed: focus, targeted: true, focusLetters: [focus] });
      expect(focusLetters).toEqual([focus]);
      for (const word of text.split(' ')) {
        expect(word).not.toMatch(/^\p{M}|\u094D$/u);
        expect(word.includes(focus) || hindi.words.includes(word) || hindi.lessonWords.includes(word)).toBe(true);
      }
    }
  });

  it('counts a whole letter for each unit and blames only the wrong part', () => {
    const stats = summarizeLearningAttempts([attempt('दि'), attempt('दि', 'दा')], 35, dimensions);
    expect(stats.get('द')).toMatchObject({ occurrences: 2, accuracy: 100, avgTimeMs: 150 });
    expect(stats.get('ि')).toMatchObject({ occurrences: 2, accuracy: 50, avgTimeMs: 150 });
    expect(stats.has('दि')).toBe(false);
  });

  it('unlocks the next unit from lessons that use signs, and shows their history', () => {
    const letters = ['का', 'म', 'न', 'र', 'ल'];
    recordLearningSession(lesson(1, letters));
    recordLearningSession(lesson(2, letters));
    const { newlyUnlocked } = recordLearningSession(lesson(3, letters));
    expect(newlyUnlocked).toEqual([hindi.learningOrder[6]]);
    expect(getAllCharacterStats({ dimensions }).find(stat => stat.char === 'ा')).toMatchObject({ mastered: true });
    expect(getCharacterHistory('ा', { dimensions })).toHaveLength(3);
  });

  it('keeps what an existing learner had introduced, letter by letter', () => {
    localStorage.setItem('typingforge:v3:guest:learning', JSON.stringify({ learningVersion: LEARNING_VERSION, owner: 'guest', introduced: { 'hi|native|prose|keyboard': ['क', 'म', 'न', 'र', 'ह', 'स', 'दि'] }, legacyStats: {}, sessions: [], serverVersion: 0 }));
    expect(getUnlockedLetters({ dimensions })).toEqual(['क', 'म', 'न', 'र', 'ह', 'स', 'द', 'ि']);
  });
});
