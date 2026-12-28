import unitManifestJson from '../../content/unit.json';
import { ch01Part1, ch01Part2, ch01Part3 } from './chapters/ch01-intro-ai';
import { ch01B1Board } from './chapters/ch01-intro-ai/slices/b1';
import { ch01B2Board } from './chapters/ch01-intro-ai/slices/b2';
import { ch01B21Board } from './chapters/ch01-intro-ai/slices/b2_1';
import { ch01B22Board } from './chapters/ch01-intro-ai/slices/b2_2';
import { ch01B23Board } from './chapters/ch01-intro-ai/slices/b2_3';
import { ch01B3Board } from './chapters/ch01-intro-ai/slices/b3';
import { ch01B31Board } from './chapters/ch01-intro-ai/slices/b3_1';
import { starterPart } from './chapters/template';
import type { DevSliceDefinition, PartDefinition, UnitManifest } from './engine/types';

export const UNIT_MANIFEST = unitManifestJson as UnitManifest;

/**
 * Playable Parts registered in the Tives Academy Player.
 * Add new Chapter Parts here as Chapters 1–4 are authored.
 */
export const REGISTERED_PARTS: readonly PartDefinition[] = [
  ch01Part1,
  ch01Part2,
  ch01Part3,
  starterPart,
];

/**
 * Optional isolated dev prototyping slices accessible via `#dev/<sliceId>`.
 */
export const DEV_SLICES: readonly DevSliceDefinition[] = [
  ch01B1Board,
  ch01B2Board,
  ch01B3Board,
  ch01B21Board,
  ch01B22Board,
  ch01B23Board,
  ch01B31Board,
];
