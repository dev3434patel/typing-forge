import type { SkillMap } from '@/domain/progression/types';
import { buildSkillModel, evidenceFromSkillMap, weakFocus } from '@/domain/skill-model/model';

const DRILLABLE = /^[a-z0-9.,;:!?()[\]{}+=_'-]{1,2}$/i;

/**
 * Up to five measured keys and bigrams to drill, from a caller-selected
 * owner/layout/language/method/domain skill map. A skill qualifies when we are at least
 * 80% sure it is weak (Bayesian rule in `domain/skill-model`); the list is ordered by
 * expected time saved, and a weak bigram stands in for its own letters.
 */
export function trainingProblemFocus(skills: SkillMap, limit = 5): string[] {
  const evidence = evidenceFromSkillMap(skills);
  const model = buildSkillModel(evidence.keys, evidence.bigrams);
  return weakFocus(model, { limit: Math.max(0, Math.min(5, Math.floor(limit))), accept: (key) => DRILLABLE.test(key) });
}
