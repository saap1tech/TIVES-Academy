import p2En from '../../../../../../content/ch01-intro-ai/parts/p2-ai-family-and-llms.en.json';
import type { PartScript } from '../../../../engine/types';
import { createBeatReviewBoard } from '../board';
import { s1TokenLoop } from './s1_token_loop';
import { s2ScaleSmallMed } from './s2_scale_small_med';
import { s3ScaleLarge } from './s3_scale_large';

export const ch01B22Slices = [s1TokenLoop, s2ScaleSmallMed, s3ScaleLarge] as const;

export const ch01B22Board = createBeatReviewBoard({
  id: 'ch01-b22-board',
  beatCode: '2.2',
  title: 'Scaling Autocomplete',
  script: p2En as PartScript,
  slices: ch01B22Slices,
});
