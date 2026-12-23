import administrative from './administrative.json';
import banking from './banking.json';
import currentAffairs from './current-affairs.json';
import general from './general.json';
import legal from './legal.json';

import { pickPassages, type BankPassage, type BuiltPassage, type PassageChoice } from './model';

export * from './model';

/** The whole bank, loaded at once (tests and tools). The app loads one style at a time through ./lazy. */
export const HINDI_PASSAGE_BANK: readonly BankPassage[] = [administrative, legal, general, banking, currentAffairs].flat() as BankPassage[];

export function buildBankPassage(choice: PassageChoice): BuiltPassage {
  return pickPassages(HINDI_PASSAGE_BANK, choice);
}
