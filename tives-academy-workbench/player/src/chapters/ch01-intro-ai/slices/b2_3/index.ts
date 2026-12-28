import p2En from '../../../../../../content/ch01-intro-ai/parts/p2-ai-family-and-llms.en.json';
import type { PartScript } from '../../../../engine/types';
import { createBeatReviewBoard } from '../board';
import { s1CarWash } from './s1_car_wash';
import { s2ConfidentBluff } from './s2_confident_bluff';
import { s3ElizaNarrowAgi } from './s3_eliza_narrow_agi';

export const ch01B23Slices = [s1CarWash, s2ConfidentBluff, s3ElizaNarrowAgi] as const;

export const ch01B23Board = createBeatReviewBoard({
  id: 'ch01-b23-board',
  beatCode: '2.3',
  title: 'Fluency vs. Understanding',
  script: p2En as PartScript,
  slices: ch01B23Slices,
});
