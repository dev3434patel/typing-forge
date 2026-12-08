/**
 * TYPING ENGINE TEST SUITE
 * Tests for typing test calculations and state management
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  getCharacterStates,
  saveTestResult,
  getTestHistory,
  getPersonalBest,
  getInitialStats,
  type TypingStats,
  type TestResult,
} from '../typing-engine';

describe('Typing Engine', () => {
  beforeEach(() => {
    // Clear localStorage before each test
    localStorage.clear();
  });

  describe('getCharacterStates', () => {
    it('should mark correct characters', () => {
      const states = getCharacterStates('hello', 'hello', 5);
      expect(states[0].state).toBe('correct');
      expect(states[1].state).toBe('correct');
      expect(states[4].state).toBe('correct');
    });

    it('should mark incorrect characters', () => {
      const states = getCharacterStates('hello', 'hxllo', 5);
      expect(states[1].state).toBe('incorrect');
      expect(states[1].typed).toBe('x');
    });

    it('should mark current character', () => {
      const states = getCharacterStates('hello', 'he', 2);
      expect(states[2].state).toBe('current');
    });

    it('should mark upcoming characters', () => {
      const states = getCharacterStates('hello', 'he', 2);
      expect(states[3].state).toBe('upcoming');
      expect(states[4].state).toBe('upcoming');
    });

    it('should handle empty typed text', () => {
      const states = getCharacterStates('hello', '', 0);
      expect(states[0].state).toBe('current');
      expect(states[1].state).toBe('upcoming');
    });
  });

  describe('getInitialStats', () => {
    it('should return zero stats', () => {
      const stats = getInitialStats();
      expect(stats.wpm).toBe(0);
      expect(stats.rawWpm).toBe(0);
      expect(stats.accuracy).toBe(100);
      expect(stats.correctChars).toBe(0);
      expect(stats.consistency).toBe(100);
    });
  });

  describe('saveTestResult and getTestHistory', () => {
    it('should save and retrieve test result', () => {
      const result: TestResult = {
        id: 'test-1',
        wpm: 60,
        rawWpm: 65,
        accuracy: 95,
        consistency: 85,
        mode: 'time',
        duration: 30,
        correctChars: 150,
        incorrectChars: 8,
        totalChars: 158,
        errors: 8,
        date: new Date().toISOString(),
        wpmHistory: [55, 60, 65],
      };

      saveTestResult(result);
      const history = getTestHistory();

      expect(history.length).toBe(1);
      expect(history[0].id).toBe('test-1');
      expect(history[0].wpm).toBe(60);
    });

    it('should keep only last 100 results', () => {
      // Save 101 results
      for (let i = 0; i < 101; i++) {
        const result: TestResult = {
          id: `test-${i}`,
          wpm: 50 + i,
          rawWpm: 55 + i,
          accuracy: 95,
          consistency: 85,
          mode: 'time',
          duration: 30,
          correctChars: 100,
          incorrectChars: 5,
          totalChars: 105,
          errors: 5,
          date: new Date().toISOString(),
          wpmHistory: [],
        };
        saveTestResult(result);
      }

      const history = getTestHistory();
      expect(history.length).toBe(100);
      // Most recent should be test-100
      expect(history[0].id).toBe('test-100');
      // Oldest should be test-1
      expect(history[99].id).toBe('test-1');
    });

    it('should return empty array when no history', () => {
      const history = getTestHistory();
      expect(history).toEqual([]);
    });
  });

  describe('getPersonalBest', () => {
    it('should return null for empty history', () => {
      expect(getPersonalBest()).toBeNull();
    });

    it('should find best WPM and accuracy', () => {
      const results: TestResult[] = [
        {
          id: '1',
          wpm: 50,
          rawWpm: 55,
          accuracy: 90,
          consistency: 80,
          mode: 'time',
          duration: 30,
          correctChars: 100,
          incorrectChars: 10,
          totalChars: 110,
          errors: 10,
          date: new Date().toISOString(),
          wpmHistory: [],
        },
        {
          id: '2',
          wpm: 70,
          rawWpm: 75,
          accuracy: 95,
          consistency: 85,
          mode: 'time',
          duration: 30,
          correctChars: 140,
          incorrectChars: 7,
          totalChars: 147,
          errors: 7,
          date: new Date().toISOString(),
          wpmHistory: [],
        },
        {
          id: '3',
          wpm: 60,
          rawWpm: 65,
          accuracy: 98,
          consistency: 90,
          mode: 'time',
          duration: 30,
          correctChars: 120,
          incorrectChars: 2,
          totalChars: 122,
          errors: 2,
          date: new Date().toISOString(),
          wpmHistory: [],
        },
      ];

      results.forEach(saveTestResult);
      const best = getPersonalBest();

      expect(best).not.toBeNull();
      expect(best?.wpm).toBe(70); // Highest WPM
      expect(best?.accuracy).toBe(98); // Highest accuracy
    });
  });
});
