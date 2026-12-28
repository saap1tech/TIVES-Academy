import p1En from '../../../../../../content/ch01-intro-ai/parts/p1-what-is-ai.en.json';
import type { PartScript } from '../../../../engine/types';
import { createBeatReviewBoard } from '../board';
import { s1Hook } from './s1_hook';
import { s2Sort } from './s2_sort';
import { s3Reveal } from './s3_reveal';
import { s4Cracks } from './s4_cracks';

export const ch01B1Slices = [s1Hook, s2Sort, s3Reveal, s4Cracks] as const;

export const ch01B1Board = createBeatReviewBoard({
  id: 'ch01-b1-board',
  beatCode: '1.1',
  title: 'What Does "AI" Actually Mean?',
  script: p1En as PartScript,
  slices: ch01B1Slices,
});
