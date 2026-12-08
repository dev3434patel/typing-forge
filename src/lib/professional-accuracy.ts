/**
 * Historical final-text report adapter (legacy-v2).
 * Delegates rate, consistency, median, and Soukoreff breakdown math to `@/domain/metrics/canonical`
 * while preserving the legacy ProfessionalAccuracyReport return shape.
 */

import {
  computeCanonicalMetrics,
  computeMedian,
  graphemes,
  type KeystrokeEvent,
} from '@/domain/metrics/canonical';
import { calculateWpm, calculateRawWpm, calculateConsistency } from './metrics-engine';

export interface Keystroke {
  key: string;
  char: string;
  timestamp: number;
  position: number;
  expected?: string;
  isCorrect?: boolean;
}

export interface CharComparison {
  position: number;
  typedChar: string | null;
  targetChar: string | null;
  status: 'CORRECT' | 'INCORRECT' | 'MISSED' | 'EXTRA' | 'UNTYPED';
  errorType: string | null;
}

export interface ErrorAnalysis {
  typos: Array<{ position: number; expected: string; typed: string; similarity: number }>;
  misses: Array<{ position: number; expectedChar: string }>;
  extras: Array<{ position: number; extraChar: string }>;
  totalErrors: number;
  errorRate: number;
}

export interface CharTypeDistribution {
  letters: { correct: number; incorrect: number; accuracy: number };
  numbers: { correct: number; incorrect: number; accuracy: number };
  spaces: { correct: number; incorrect: number; accuracy: number };
  punctuation: { correct: number; incorrect: number; accuracy: number };
}

export interface KeystrokeIntervals {
  average: number;
  min: number;
  max: number;
  median: number;
  stdDev: number;
}

export interface SkillAssessment {
  skillLevel: 'LEARNING' | 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'PROFESSIONAL';
  overallRating: number;
  strengths: string[];
  improvements: string[];
}

export interface ProfessionalAccuracyReport {
  // Overview
  overview: {
    accuracy: number;
    wpm: number;
    netWpm: number;
    rawWpm: number;
    consistency: number;
    duration: number;
    timestamp: string;
  };

  // Detailed Accuracy
  accuracy: {
    typed: number;
    target: number;
    adjusted: number;
    final: number;
    correctChars: number;
    incorrectChars: number;
    extraChars: number;
    missedChars: number;
    totalTargetChars: number;
    totalTypedChars: number;
    backspaceUsed: boolean;
    backspaceCount: number;
  };

  // Typing Metrics
  typing: {
    totalCharsTyped: number;
    totalKeystrokes: number;
    backspaceCount: number;
    backspacePercentage: number;
    wpm: number;
    rawWpm: number;
    netWpm: number;
    charsPerSecond: number;
  };

  // Error Analysis
  errors: ErrorAnalysis;

  // Character Type Distribution
  distribution: CharTypeDistribution;

  // Consistency Analysis
  consistency: {
    score: number;
    keystrokeIntervals: KeystrokeIntervals;
    peakWpm: number;
    lowestWpm: number;
    consistencyLevel: string;
  };

  // Skill Assessment
  assessment: SkillAssessment;

  // Character-by-character detail
  charComparison: CharComparison[];
}

// Keyboard adjacency map for similarity scoring
const ADJACENT_KEYS: Record<string, string[]> = {
  'q': ['w', 'a'],
  'w': ['q', 'e', 's', 'a'],
  'e': ['w', 'r', 'd', 's'],
  'r': ['e', 't', 'f', 'd'],
  't': ['r', 'y', 'g', 'f'],
  'y': ['t', 'u', 'h', 'g'],
  'u': ['y', 'i', 'j', 'h'],
  'i': ['u', 'o', 'k', 'j'],
  'o': ['i', 'p', 'l', 'k'],
  'p': ['o', 'l'],
  'a': ['q', 'w', 's', 'z'],
  's': ['a', 'w', 'e', 'd', 'z', 'x'],
  'd': ['s', 'e', 'r', 'f', 'x', 'c'],
  'f': ['d', 'r', 't', 'g', 'c', 'v'],
  'g': ['f', 't', 'y', 'h', 'v', 'b'],
  'h': ['g', 'y', 'u', 'j', 'b', 'n'],
  'j': ['h', 'u', 'i', 'k', 'n', 'm'],
  'k': ['j', 'i', 'o', 'l', 'm'],
  'l': ['k', 'o', 'p'],
  'z': ['a', 's', 'x'],
  'x': ['z', 's', 'd', 'c'],
  'c': ['x', 'd', 'f', 'v'],
  'v': ['c', 'f', 'g', 'b'],
  'b': ['v', 'g', 'h', 'n'],
  'n': ['b', 'h', 'j', 'm'],
  'm': ['n', 'j', 'k'],
};

function calculateCharSimilarity(char1: string, char2: string): number {
  if (char1 === char2) return 100;

  const c1 = char1.toLowerCase();
  const c2 = char2.toLowerCase();

  // Check case difference
  if (c1 === c2) return 85;

  // Check keyboard adjacency
  if (ADJACENT_KEYS[c1]?.includes(c2) || ADJACENT_KEYS[c2]?.includes(c1)) {
    return 70;
  }

  return 0;
}

function getCharType(char: string): 'letters' | 'numbers' | 'spaces' | 'punctuation' {
  if (/\p{L}/u.test(char)) return 'letters';
  if (/\p{N}/u.test(char)) return 'numbers';
  if (/\s/u.test(char)) return 'spaces';
  return 'punctuation';
}

function calculateMedian(arr: number[]): number {
  return computeMedian(arr) ?? 0;
}

function calculateStdDev(arr: number[]): number {
  if (arr.length < 2) return 0;
  const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
  const variance = arr.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / arr.length;
  return Math.sqrt(variance);
}

export function generateProfessionalAccuracyReport(
  targetText: string,
  typedText: string,
  keystrokeLog: Keystroke[],
  durationSeconds: number,
  backspaceCount: number,
  wpmHistory: number[],
  isTimeBasedTest: boolean = false // CRITICAL: Add mode parameter to correctly calculate missed chars
): ProfessionalAccuracyReport {
  const typedUnits = graphemes(typedText);
  const targetUnits = graphemes(targetText);
  durationSeconds = Number.isFinite(durationSeconds) ? Math.max(0, durationSeconds) : 0;
  // CRITICAL FIX: For time-based tests, only analyze what was actually typed
  // Don't count untyped remaining text as "missed" errors
  // The comparison should be based on the shorter of the two texts
  const comparisonLength = Math.min(typedUnits.length, targetUnits.length);
  const charComparison: CharComparison[] = [];

  // Character type distribution - only count what was actually typed
  const distribution: CharTypeDistribution = {
    letters: { correct: 0, incorrect: 0, accuracy: 0 },
    numbers: { correct: 0, incorrect: 0, accuracy: 0 },
    spaces: { correct: 0, incorrect: 0, accuracy: 0 },
    punctuation: { correct: 0, incorrect: 0, accuracy: 0 },
  };

  // Calculate character-by-character comparison
  // CRITICAL: Ensure perfect accuracy calculation - compare character by character exactly
  let correctChars = 0;
  let incorrectChars = 0;
  let extraChars = 0;
  // CRITICAL FIX: missedChars should NOT count untyped remaining text for time-based tests
  // For non-time tests, count untyped remainder as missed
  // For time-based tests, missedChars = 0 (untyped remainder is expected)
  let missedChars = 0;

  // Compare only what was typed against the corresponding target characters
  // PERFECT ACCURACY: Character-by-character exact comparison

  for (let i = 0; i < comparisonLength; i++) {
    const typedChar = typedUnits[i];
    const targetChar = targetUnits[i];

    let status: CharComparison['status'] = 'UNTYPED';
    let errorType: string | null = null;

    // PERFECT COMPARISON: Exact character match (case-sensitive, whitespace-sensitive)
    // This ensures 100% accuracy when all characters match exactly
    const isMatch = typedChar === targetChar;


    if (isMatch) {
      status = 'CORRECT';
      correctChars++;
      const charType = getCharType(targetChar);
      distribution[charType].correct++;
    } else {
      // Only mark as incorrect if characters don't match exactly
      status = 'INCORRECT';
      errorType = 'TYPO';
      incorrectChars++;
      const charType = getCharType(targetChar);
      distribution[charType].incorrect++;
    }

    charComparison.push({
      position: i,
      typedChar,
      targetChar,
      status,
      errorType,
    });
  }


  // Handle extra characters ONLY if typed more than target (rare case)
  for (let i = comparisonLength; i < typedUnits.length; i++) {
    extraChars++;
    charComparison.push({
      position: i,
      typedChar: typedUnits[i],
      targetChar: null,
      status: 'EXTRA',
      errorType: 'EXTRA_CHAR',
    });
  }

  // CRITICAL FIX: Handle missed characters based on test mode
  // For time-based tests: Don't count untyped remainder as missed (expected behavior)
  // For non-time tests: Count untyped remainder as missed characters
  if (!isTimeBasedTest && targetUnits.length > typedUnits.length) {
    missedChars = targetUnits.length - typedUnits.length;
    // Add missed characters to charComparison for completeness
    for (let i = typedUnits.length; i < targetUnits.length; i++) {
      charComparison.push({
        position: i,
        typedChar: null,
        targetChar: targetUnits[i],
        status: 'MISSED',
        errorType: 'MISSED_CHAR',
      });
    }
  }
  // For time-based tests, missedChars remains 0 (untyped remainder is expected)

  // Calculate distribution accuracies
  // PERFECT ACCURACY: Each character type accuracy should be 100% when all characters are correct
  Object.keys(distribution).forEach((key) => {
    const type = key as keyof CharTypeDistribution;
    const total = distribution[type].correct + distribution[type].incorrect;
    // PERFECT ACCURACY: If all characters of this type are correct, accuracy = 100%
    distribution[type].accuracy = total > 0
      ? Math.round((distribution[type].correct / total) * 10000) / 100
      : 100;
    // Ensure accuracy is never above 100% or below 0%
    distribution[type].accuracy = Math.max(0, Math.min(100, distribution[type].accuracy));
  });

  // Calculate accuracy percentages - CANONICAL FORMULA
  // Formula: accuracy = (correctChars / totalDenominator) * 100
  // Where totalDenominator = correctChars + incorrectChars + missedChars + extraChars
  // This matches metrics-engine.calculateAccuracy() exactly
  // PERFECT ACCURACY: When all typed characters match target, accuracy = 100%

  const totalTypedChars = typedUnits.length;
  const totalTargetChars = targetUnits.length;

  // CANONICAL DENOMINATOR: correctChars + incorrectChars + missedChars + extraChars
  // Note: For time-based tests, missedChars is already 0 (untyped remainder not counted)
  const totalDenominator = correctChars + incorrectChars + missedChars + extraChars;

  // Primary accuracy using canonical formula
  // Empty test (no characters typed) = 100% accuracy (perfect, nothing wrong)
  // PERFECT TYPING: If correctChars = totalTypedChars and incorrectChars = 0, accuracy = 100%
  const typedAccuracy = totalDenominator > 0
    ? (correctChars / totalDenominator) * 100
    : 100;

  // Target-based accuracy (for reference, not used for final)
  const targetAccuracy = totalTargetChars > 0
    ? (correctChars / totalTargetChars) * 100
    : 100;

  // Final accuracy using canonical formula
  // PERFECT ACCURACY: Round to 2 decimal places for precision
  const finalAccuracy = Math.round(typedAccuracy * 100) / 100;

  // PERFECT ACCURACY: If final typed text matches target perfectly (all correct, no errors),
  // user deserves 100% accuracy regardless of backspace usage
  // Backspace is a tool for correction - if corrections result in perfect final text, reward it!
  // Only penalize if there are actual errors in the final result
  // NO CAP - Perfect final result = 100% accuracy always!

  // Adjusted accuracy for detailed reporting
  const adjustedAccuracy = totalTypedChars > 0
    ? Math.max(0, ((correctChars) / totalTypedChars) * 100)
    : 0;

  // Analyze errors
  const errors: ErrorAnalysis = {
    typos: [],
    misses: [],
    extras: [],
    totalErrors: 0,
    errorRate: 0,
  };

  charComparison.forEach((char) => {
    if (char.status === 'INCORRECT' && char.typedChar && char.targetChar) {
      errors.typos.push({
        position: char.position,
        expected: char.targetChar,
        typed: char.typedChar,
        similarity: calculateCharSimilarity(char.typedChar, char.targetChar),
      });
      errors.totalErrors++;
    } else if (char.status === 'MISSED' && char.targetChar) {
      errors.misses.push({
        position: char.position,
        expectedChar: char.targetChar,
      });
      errors.totalErrors++;
    } else if (char.status === 'EXTRA' && char.typedChar) {
      errors.extras.push({
        position: char.position,
        extraChar: char.typedChar,
      });
      errors.totalErrors++;
    }
  });

  // CRITICAL FIX: Calculate error rate based on what was actually typed, not total target
  // PERFECT ACCURACY: Error rate should be 0% when all characters are correct
  // Error rate = (totalErrors / totalTypedChars) * 100
  // When accuracy = 100%, error rate = 0%
  errors.errorRate = totalTypedChars > 0
    ? Math.round((errors.totalErrors / totalTypedChars) * 10000) / 100
    : 0;
  // Ensure error rate is never negative or above 100%
  errors.errorRate = Math.max(0, Math.min(100, errors.errorRate));

  // Calculate keystroke intervals
  const intervals: number[] = [];
  for (let i = 1; i < keystrokeLog.length; i++) {
    const interval = keystrokeLog[i].timestamp - keystrokeLog[i - 1].timestamp;
    if (Number.isFinite(interval) && interval >= 0) intervals.push(interval);
  }

  const keystrokeIntervals: KeystrokeIntervals = {
    average: intervals.length > 0 ? Math.round(intervals.reduce((a, b) => a + b, 0) / intervals.length) : 0,
    min: intervals.length > 0 ? Math.round(Math.min(...intervals)) : 0,
    max: intervals.length > 0 ? Math.round(Math.max(...intervals)) : 0,
    median: Math.round(calculateMedian(intervals)),
    stdDev: Math.round(calculateStdDev(intervals)),
  };

  const consistencyScore = wpmHistory.length ? calculateConsistency(wpmHistory) : 0;

  // CANONICAL METRICS: Use metrics-engine for WPM calculations
  // Reference: metrics-engine.ts -> calculateWpm() and calculateRawWpm()
  // Formula: WPM = (correctChars / 5) / (elapsedMs / 60000)
  // Formula: Raw WPM = (totalTypedChars / 5) / (elapsedMs / 60000)
  // Net WPM matches canonical definition: correctChars only (same as WPM in metrics-engine)
  const durationMs = durationSeconds * 1000;
  const canonicalEvents: KeystrokeEvent[] = keystrokeLog.map((ks) =>
    ks.key === 'Backspace' || ks.char === ''
      ? { t: ks.timestamp, kind: 'backspace' as const }
      : { t: ks.timestamp, kind: 'char' as const, char: ks.char, expected: ks.expected ?? null },
  );
  const canonicalBreakdown = computeCanonicalMetrics({
    presentedText: isTimeBasedTest ? targetUnits.slice(0, typedUnits.length).join('') : targetText,
    transcribedText: typedText,
    events: canonicalEvents,
    caseSensitive: true,
    strictQuotes: true,
    explicitActiveDurationMs: durationMs,
    minWpmDurationMs: 0,
  });
  const wpm = calculateWpm(correctChars, durationMs);
  const rawWpm =
    canonicalBreakdown.rawWpm !== null && typedUnits.length === canonicalBreakdown.charKeystrokes
      ? Math.round(canonicalBreakdown.rawWpm)
      : calculateRawWpm(totalTypedChars, durationMs);
  // Net WPM = correctChars / 5 / durationMinutes (matches computeSessionMetrics canonical definition)
  const netWpm = calculateWpm(correctChars, durationMs);
  const charsPerSecond = durationSeconds > 0 ? Math.round((totalTypedChars / durationSeconds) * 100) / 100 : 0;

  // Peak and lowest WPM from history
  const finiteHistory = wpmHistory.filter(value => Number.isFinite(value) && value >= 0);
  const peakWpm = finiteHistory.length ? Math.max(...finiteHistory) : wpm;
  const lowestWpm = finiteHistory.length ? Math.min(...finiteHistory) : wpm;

  // Consistency level description
  const getConsistencyLevel = (score: number): string => {
    if (score >= 90) return 'EXCELLENT - Very consistent typing rhythm';
    if (score >= 75) return 'GOOD - Mostly consistent with minor variations';
    if (score >= 60) return 'MODERATE - Notable variations in speed';
    if (score >= 40) return 'FAIR - Significant speed fluctuations';
    return 'NEEDS WORK - Highly variable typing rhythm';
  };

  // Skill assessment
  const assessSkillLevel = (accuracy: number, wpmVal: number): SkillAssessment['skillLevel'] => {
    if (accuracy >= 98 && wpmVal >= 80) return 'PROFESSIONAL';
    if (accuracy >= 95 && wpmVal >= 60) return 'ADVANCED';
    if (accuracy >= 90 && wpmVal >= 40) return 'INTERMEDIATE';
    if (accuracy >= 85 && wpmVal >= 25) return 'BEGINNER';
    return 'LEARNING';
  };

  // Identify strengths
  const identifyStrengths = (): string[] => {
    const strengths: string[] = [];

    // Best character type
    let bestType = 'letters';
    let bestAcc = 0;
    Object.entries(distribution).forEach(([type, data]) => {
      if (data.accuracy > bestAcc && (data.correct + data.incorrect) > 0) {
        bestAcc = data.accuracy;
        bestType = type;
      }
    });

    if (bestAcc >= 98) {
      strengths.push(`Excellent ${bestType} typing (${bestAcc}% accuracy)`);
    }

    if (consistencyScore >= 80) {
      strengths.push(`Highly consistent typing rhythm (${consistencyScore}% consistency)`);
    }

    if (wpm >= 60) {
      strengths.push(`Fast typing speed (${wpm} WPM)`);
    }

    if (finalAccuracy >= 98) {
      strengths.push(`Outstanding accuracy (${finalAccuracy}%)`);
    }

    if (backspaceCount === 0 && incorrectChars === 0) {
      strengths.push('Perfect typing with no corrections needed');
    }

    return strengths.length > 0 ? strengths : ['Good effort! Keep practicing to improve.'];
  };

  // Identify improvements
  const identifyImprovements = (): string[] => {
    const improvements: string[] = [];

    // Worst character type
    let worstType: string | null = null;
    let worstAcc = 100;
    Object.entries(distribution).forEach(([type, data]) => {
      const total = data.correct + data.incorrect;
      if (total > 0 && data.accuracy < worstAcc && data.accuracy < 95) {
        worstAcc = data.accuracy;
        worstType = type;
      }
    });

    if (worstType) {
      improvements.push(`Focus on ${worstType} accuracy (currently ${worstAcc}%)`);
    }

    if (backspaceCount > totalTypedChars * 0.1) {
      improvements.push('Reduce corrections - aim for accuracy over speed initially');
    }

    if (consistencyScore < 70) {
      improvements.push('Work on maintaining a steady typing rhythm');
    }

    if (errors.typos.length > 3) {
      // Find common error patterns
      const commonErrors = errors.typos.slice(0, 3).map(e => `${e.typed}→${e.expected}`).join(', ');
      improvements.push(`Practice commonly mistyped keys: ${commonErrors}`);
    }

    if (wpm < 40 && finalAccuracy >= 95) {
      improvements.push('Great accuracy! Now focus on gradually increasing speed');
    }

    return improvements.length > 0 ? improvements : ['Keep up the great work!'];
  };

  // Calculate overall rating (0-100)
  const calculateOverallRating = (): number => {
    const accuracyScore = finalAccuracy * 0.45; // 45% weight
    const speedScore = Math.min(100, (wpm / 100) * 100) * 0.30; // 30% weight
    const consistencyScoreWeighted = consistencyScore * 0.25; // 25% weight

    return Math.round((accuracyScore + speedScore + consistencyScoreWeighted) * 10) / 10;
  };

  const skillLevel = assessSkillLevel(finalAccuracy, wpm);

  return {
    overview: {
      accuracy: finalAccuracy,
      wpm,
      netWpm: Math.max(0, netWpm),
      rawWpm,
      consistency: consistencyScore,
      duration: Math.round(durationSeconds * 100) / 100,
      timestamp: new Date().toISOString(),
    },
    accuracy: {
      typed: Math.round(typedAccuracy * 100) / 100,
      target: Math.round(targetAccuracy * 100) / 100,
      adjusted: Math.round(adjustedAccuracy * 100) / 100,
      final: finalAccuracy,
      correctChars,
      incorrectChars,
      extraChars,
      missedChars, // Will be 0 for time-based tests since we don't count untyped text
      totalTargetChars,
      totalTypedChars,
      backspaceUsed: backspaceCount > 0,
      backspaceCount,
    },
    typing: {
      totalCharsTyped: totalTypedChars,
      totalKeystrokes: keystrokeLog.length,
      backspaceCount,
      backspacePercentage: keystrokeLog.length > 0
        ? Math.round((backspaceCount / keystrokeLog.length) * 10000) / 100
        : 0,
      wpm,
      rawWpm,
      netWpm: Math.max(0, netWpm),
      charsPerSecond,
    },
    errors,
    distribution,
    consistency: {
      score: consistencyScore,
      keystrokeIntervals,
      peakWpm,
      lowestWpm,
      consistencyLevel: getConsistencyLevel(consistencyScore),
    },
    assessment: {
      skillLevel,
      overallRating: calculateOverallRating(),
      strengths: identifyStrengths(),
      improvements: identifyImprovements(),
    },
    charComparison,
  };
}

// Generate text report for console or export
export function generateTextReport(report: ProfessionalAccuracyReport): string {
  return `
╔════════════════════════════════════════════════════════════════╗
║         PROFESSIONAL TYPING TEST ACCURACY REPORT               ║
╚════════════════════════════════════════════════════════════════╝

📊 OVERVIEW METRICS
├─ Final Accuracy: ${report.overview.accuracy}%
├─ WPM: ${report.overview.wpm} (Raw: ${report.typing.rawWpm})
├─ Net WPM: ${report.overview.netWpm}
├─ Consistency: ${report.overview.consistency}%
└─ Duration: ${report.overview.duration}s

✅ ACCURACY BREAKDOWN
├─ Correct Characters: ${report.accuracy.correctChars}/${report.accuracy.totalTargetChars}
├─ Incorrect Characters: ${report.accuracy.incorrectChars}
├─ Missed Characters: ${report.accuracy.missedChars}
├─ Extra Characters: ${report.accuracy.extraChars}
├─ Error Rate: ${report.errors.errorRate}%
└─ Backspace Count: ${report.typing.backspaceCount} (${report.typing.backspacePercentage}%)

⌨️  TYPING METRICS
├─ Total Keystrokes: ${report.typing.totalKeystrokes}
├─ Total Chars Typed: ${report.typing.totalCharsTyped}
├─ Chars/Second: ${report.typing.charsPerSecond}
├─ Average Interval: ${report.consistency.keystrokeIntervals.average}ms
├─ Min/Max Interval: ${report.consistency.keystrokeIntervals.min}ms / ${report.consistency.keystrokeIntervals.max}ms
└─ Peak WPM: ${report.consistency.peakWpm}

❌ ERROR ANALYSIS
├─ Total Errors: ${report.errors.totalErrors}
├─ Typos: ${report.errors.typos.length}
├─ Missed Characters: ${report.errors.misses.length}
└─ Extra Characters: ${report.errors.extras.length}

📈 CHARACTER TYPE DISTRIBUTION
├─ Letters: ${report.distribution.letters.correct}/${report.distribution.letters.correct + report.distribution.letters.incorrect} (${report.distribution.letters.accuracy}%)
├─ Numbers: ${report.distribution.numbers.correct}/${report.distribution.numbers.correct + report.distribution.numbers.incorrect} (${report.distribution.numbers.accuracy}%)
├─ Spaces: ${report.distribution.spaces.correct}/${report.distribution.spaces.correct + report.distribution.spaces.incorrect} (${report.distribution.spaces.accuracy}%)
└─ Punctuation: ${report.distribution.punctuation.correct}/${report.distribution.punctuation.correct + report.distribution.punctuation.incorrect} (${report.distribution.punctuation.accuracy}%)

💪 SKILL ASSESSMENT
├─ Skill Level: ${report.assessment.skillLevel}
├─ Overall Rating: ${report.assessment.overallRating}/100
├─ Consistency Level: ${report.consistency.consistencyLevel}
│
├─ Strengths:
│  ${report.assessment.strengths.map(s => '✓ ' + s).join('\n│  ')}
│
└─ Areas for Improvement:
   ${report.assessment.improvements.map(i => '→ ' + i).join('\n   ')}

════════════════════════════════════════════════════════════════
Report Generated: ${report.overview.timestamp}
════════════════════════════════════════════════════════════════
`;
}
