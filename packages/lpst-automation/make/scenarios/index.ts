import type { Scenario } from '../compile.ts';
import { giftCards } from './gift-cards/scenario.ts';

/** Every scenario this package owns, by the name its folder has. */
export const scenarios = {
  'gift-cards': giftCards,
} as const satisfies Readonly<Record<string, Scenario>>;
