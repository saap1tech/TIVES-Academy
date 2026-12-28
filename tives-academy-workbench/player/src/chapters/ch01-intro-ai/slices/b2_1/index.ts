import p2En from '../../../../../../content/ch01-intro-ai/parts/p2-ai-family-and-llms.en.json';
import type { PartScript } from '../../../../engine/types';
import { createBeatReviewBoard } from '../board';
import { s1AiToMl } from './s1_ai_to_ml';
import { s2DeepLearning } from './s2_deep_learning';
import { s3GenaiAndSegue } from './s3_genai_and_segue';

export const ch01B21Slices = [s1AiToMl, s2DeepLearning, s3GenaiAndSegue] as const;

export const ch01B21Board = createBeatReviewBoard({
  id: 'ch01-b21-board',
  beatCode: '2.1',
  title: 'Earning the AI Family Map',
  script: p2En as PartScript,
  slices: ch01B21Slices,
});
