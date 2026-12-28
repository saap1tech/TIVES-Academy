import { ch1_prototype } from './ch1_prototype';
import { ch2_prototype } from './ch2_prototype';
import { s1_1a_opening } from './s1_1a_opening';
import { s1_1b_space } from './s1_1b_space';
import { s1_1c_dataset } from './s1_1c_dataset';
import { s1_1c_eco } from './s1_1c_eco';
import { s1_2_cue } from './s1_2_cue';
import { slice1_2a_classify } from './s1_2a_classify';
import { s1_2b_debrief } from './s1_2b_debrief';
import { s1_3a_rules_ui } from './s1_3a_rules_ui';
import { s1_3b_rules_live } from './s1_3b_rules_live';
import { s2_1a_mlp_neuron } from './s2_1a_mlp_neuron';
import { s2_1b_multilayer } from './s2_1b_multilayer';
import { s2_1c_qa } from './s2_1c_qa';
import { s2_2a_vertical_dock } from './s2_2a_vertical_dock';
import { s2_2_line_geometry } from './s2_2_line_geometry';
import { s2_2b_train_neuron } from './s2_2b_train_neuron';
import { s2_4_linear_limit } from './s2_4_linear_limit';
import { s3_block_a_folding } from './s3_block_a_folding';
import { s3_1a_hidden_intro } from './s3_1a_hidden_intro';
import { s3_1b_mapping } from './s3_1b_mapping';
import { s3_2_activations } from './s3_2_activations';
import { s3_3_balance_trio } from './s3_3_balance_trio';
import { s3_4_auto_train } from './s3_4_auto_train';
import { ch3_prototype } from './ch3_prototype';
import type { SliceDefinition } from './types';

/** Primary 3-chapter demo sequence */
export const CHAPTERS: SliceDefinition[] = [
  ch1_prototype,
  ch2_prototype,
  ch3_prototype,
];

/** Active navbar slices (the 3-chapter demo sequence) */
export const SLICES: SliceDefinition[] = CHAPTERS;

/** All slices including archived Chapter 1, Chapter 2 & Chapter 3 prototyping slices (reachable via direct URL hash, e.g. #eco, #3-fold) */
export const ALL_SLICES: SliceDefinition[] = [
  ch1_prototype,
  ch2_prototype,
  ch3_prototype,
  s1_1a_opening,
  s1_1b_space,
  s1_1c_dataset,
  s1_1c_eco,
  s1_2_cue,
  slice1_2a_classify,
  s1_2b_debrief,
  s1_3a_rules_ui,
  s1_3b_rules_live,
  s2_1a_mlp_neuron,
  s2_1b_multilayer,
  s2_1c_qa,
  s2_2a_vertical_dock,
  s2_2_line_geometry,
  s2_2b_train_neuron,
  s2_4_linear_limit,
  s3_block_a_folding,
  s3_1a_hidden_intro,
  s3_1b_mapping,
  s3_2_activations,
  s3_3_balance_trio,
  s3_4_auto_train,
];

/** Default to Ch. 1 — The Problem */
export function getDefaultSlice(): SliceDefinition {
  return ch1_prototype;
}

export function getSliceByHash(hash: string): SliceDefinition {
  let decoded = hash.replace(/^#/, '');
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Keep raw hash if malformed
  }
  const clean = decoded.trim().toLowerCase();
  if (!clean) return getDefaultSlice();
  return (
    ALL_SLICES.find(
      (slice) =>
        slice.code.toLowerCase() === clean || slice.id.toLowerCase() === clean
    ) ?? getDefaultSlice()
  );
}
