import { career } from './career-page';
import { cinematic } from './cinematic-page';
import { copy } from './copy-page';
import { delivery } from './delivery-page';
import { explore } from './explore-page';
import { kites } from './kites-page';
import { precision } from './precision-page';
import { roulette } from './roulette-page';
import { survival } from './survival-page';
import type { Mode } from './types';

/** Every mode on the Challenges page, in this order. To add one, write it in its own files and put it in this list. */
export const MODES: Mode[] = [career, roulette, delivery, survival, explore, precision, cinematic, kites, copy];
