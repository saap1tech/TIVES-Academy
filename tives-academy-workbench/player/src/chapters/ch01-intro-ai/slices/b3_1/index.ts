import p3En from '../../../../../../content/ch01-intro-ai/parts/p3-drawing-the-line.en.json';
import type { PartScript } from '../../../../engine/types';
import { createBeatReviewBoard } from '../board';
import { s1SetupZones } from './s1_setup_zones';
import { s2ElevenCardLab } from './s2_eleven_card_lab';
import { s3GpsPayoffClose } from './s3_gps_payoff_close';

export const ch01B31Slices = [s1SetupZones, s2ElevenCardLab, s3GpsPayoffClose] as const;

export const ch01B31Board = createBeatReviewBoard({
  id: 'ch01-b31-board',
  beatCode: '3.1',
  title: 'Drawing the Line (11-Card Lab)',
  script: p3En as PartScript,
  slices: ch01B31Slices,
});
