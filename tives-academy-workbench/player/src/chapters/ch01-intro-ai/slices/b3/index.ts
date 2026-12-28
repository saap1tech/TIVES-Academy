import p1En from '../../../../../../content/ch01-intro-ai/parts/p1-what-is-ai.en.json';
import type { PartScript } from '../../../../engine/types';
import { createBeatReviewBoard } from '../board';
import { s1DeepBlue } from './s1_deep_blue';
import { s2Moravec } from './s2_moravec';
import { s3PipelineFlip } from './s3_pipeline_flip';

export const ch01B3Slices = [s1DeepBlue, s2Moravec, s3PipelineFlip] as const;

export const ch01B3Board = createBeatReviewBoard({
  id: 'ch01-b3-board',
  beatCode: '1.3',
  title: 'Chess vs. Perception: The Historical Pivot',
  script: p1En as PartScript,
  slices: ch01B3Slices,
});
