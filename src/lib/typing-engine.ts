export interface TypingStats {
  wpm: number;
  rawWpm: number;
  accuracy: number;
  correctChars: number;
  incorrectChars: number;
  totalChars: number;
  errors: number;
  elapsedTime: number;
  consistency: number;
}

export interface CharacterState {
  char: string;
  state: 'correct' | 'incorrect' | 'current' | 'upcoming';
  typed?: string;
}

/** Logged keystroke attached to a legacy-shaped result for history and replay. */
export interface Keystroke {
  key: string;
  char: string;
  timestamp: number;
  position: number;
  expected?: string;
  isCorrect?: boolean;
}

// Display metrics (WPM, accuracy, consistency) are owned by ./typing-core and
// src/domain/metrics/canonical.ts; this module only keeps shared result shapes.

export function getCharacterStates(
  targetText: string,
  typedText: string,
  currentIndex: number
): CharacterState[] {
  const states: CharacterState[] = [];
  
  for (let i = 0; i < targetText.length; i++) {
    const targetChar = targetText[i];
    const typedChar = typedText[i];
    
    let state: CharacterState['state'];
    
    if (i < typedText.length) {
      state = typedChar === targetChar ? 'correct' : 'incorrect';
    } else if (i === currentIndex) {
      state = 'current';
    } else {
      state = 'upcoming';
    }
    
    states.push({
      char: targetChar,
      state,
      typed: typedChar
    });
  }
  
  return states;
}

export function getInitialStats(): TypingStats {
  return {
    wpm: 0,
    rawWpm: 0,
    accuracy: 100,
    correctChars: 0,
    incorrectChars: 0,
    totalChars: 0,
    errors: 0,
    elapsedTime: 0,
    consistency: 100
  };
}

export interface TestResult {
  id: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  mode: string;
  duration: number;
  correctChars: number;
  incorrectChars: number;
  totalChars: number;
  errors: number;
  date: string;
  wpmHistory: number[];
}

export function saveTestResult(result: TestResult): void {
  const history = getTestHistory().filter(item => item.id !== result.id);
  history.unshift(result);
  // Keep last 100 results
  if (history.length > 100) {
    history.pop();
  }
  try { localStorage.setItem('typingmaster_history', JSON.stringify(history)); } catch { /* History must not prevent a result from being shown. */ }
}

export function getTestHistory(): TestResult[] {
  try {
    const stored = localStorage.getItem('typingmaster_history');
    const parsed: unknown = stored ? JSON.parse(stored) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is TestResult => !!item && typeof item === 'object' && typeof item.id === 'string' && Number.isFinite(item.wpm) && Number.isFinite(item.accuracy)) : [];
  } catch { return []; }
}

export function getPersonalBest(): { wpm: number; accuracy: number } | null {
  const history = getTestHistory();
  if (history.length === 0) return null;
  
  const bestWpm = Math.max(...history.map(r => r.wpm));
  const bestAccuracy = Math.max(...history.map(r => r.accuracy));
  
  return { wpm: bestWpm, accuracy: bestAccuracy };
}
