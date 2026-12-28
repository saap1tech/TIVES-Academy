import p1En from '../../../../../../content/ch01-intro-ai/parts/p1-what-is-ai.en.json';
import type { PartScript } from '../../../../engine/types';
import { createBeatReviewBoard } from '../board';
import { s1Problem } from './s1_problem';
import { s2SpamLab } from './s2_spam_lab';
import { s3WallPolanyi } from './s3_wall_polanyi';

export const ch01B2Slices = [s1Problem, s2SpamLab, s3WallPolanyi] as const;

export const ch01B2Board = createBeatReviewBoard({
  id: 'ch01-b2-board',
  beatCode: '1.2',
  title: 'Explicit Specification Hits a Wall',
  script: p1En as PartScript,
  slices: ch01B2Slices,
});
