import p1En from '../../../../content/ch01-intro-ai/parts/p1-what-is-ai.en.json';
import p1Fr from '../../../../content/ch01-intro-ai/parts/p1-what-is-ai.fr.json';
import p2En from '../../../../content/ch01-intro-ai/parts/p2-ai-family-and-llms.en.json';
import p2Fr from '../../../../content/ch01-intro-ai/parts/p2-ai-family-and-llms.fr.json';
import p3En from '../../../../content/ch01-intro-ai/parts/p3-drawing-the-line.en.json';
import p3Fr from '../../../../content/ch01-intro-ai/parts/p3-drawing-the-line.fr.json';
import { createPartPlayer } from '../../engine/director';
import type { Locale, PartDefinition, PartScript } from '../../engine/types';
import { b1MeaningOfAi } from './b1_meaning_of_ai';
import { b2RulesBreak } from './b2_rules_break';
import { b3HistoricalPivot } from './b3_historical_pivot';
import { b21EarningTheMap } from './b2_1_earning_the_map';
import { b22ScalingAutocomplete } from './b2_2_scaling_autocomplete';
import { b23FluencyVsUnderstanding } from './b2_3_fluency_vs_understanding';
import { b31AiOrNot } from './b3_1_ai_or_not';

const P1_SCRIPTS: Partial<Record<Locale, PartScript>> = {
  en: p1En as PartScript,
  fr: p1Fr as PartScript,
};

const P2_SCRIPTS: Partial<Record<Locale, PartScript>> = {
  en: p2En as PartScript,
  fr: p2Fr as PartScript,
};

const P3_SCRIPTS: Partial<Record<Locale, PartScript>> = {
  en: p3En as PartScript,
  fr: p3Fr as PartScript,
};

export const ch01Part1: PartDefinition = {
  unitId: 'ai-foundations',
  chapterId: 'ch01-intro-ai',
  partId: 'p1-what-is-ai',
  code: '1.1',
  title: 'What AI Is, and Why Rules Break',
  estimatedMinutes: 8,
  locales: ['en', 'fr'],
  loadScript(locale: Locale): PartScript {
    return P1_SCRIPTS[locale] ?? (p1En as PartScript);
  },
  mount(container, options) {
    const script = this.loadScript(options.locale);
    return createPartPlayer(
      container,
      {
        unitId: this.unitId,
        chapterId: this.chapterId,
        partId: this.partId,
        code: this.code,
        estimatedMinutes: this.estimatedMinutes,
        script,
        beats: [b1MeaningOfAi, b2RulesBreak, b3HistoricalPivot],
      },
      options
    );
  },
};

export const ch01Part2: PartDefinition = {
  unitId: 'ai-foundations',
  chapterId: 'ch01-intro-ai',
  partId: 'p2-ai-family-and-llms',
  code: '1.2',
  title: 'The AI Family: From Clues to Autocomplete',
  estimatedMinutes: 10,
  locales: ['en', 'fr'],
  loadScript(locale: Locale): PartScript {
    return P2_SCRIPTS[locale] ?? (p2En as PartScript);
  },
  mount(container, options) {
    const script = this.loadScript(options.locale);
    return createPartPlayer(
      container,
      {
        unitId: this.unitId,
        chapterId: this.chapterId,
        partId: this.partId,
        code: this.code,
        estimatedMinutes: this.estimatedMinutes,
        script,
        beats: [b21EarningTheMap, b22ScalingAutocomplete, b23FluencyVsUnderstanding],
      },
      options
    );
  },
};

export const ch01Part3: PartDefinition = {
  unitId: 'ai-foundations',
  chapterId: 'ch01-intro-ai',
  partId: 'p3-drawing-the-line',
  code: '1.3',
  title: 'Drawing the Line',
  estimatedMinutes: 6,
  locales: ['en', 'fr'],
  loadScript(locale: Locale): PartScript {
    return P3_SCRIPTS[locale] ?? (p3En as PartScript);
  },
  mount(container, options) {
    const script = this.loadScript(options.locale);
    return createPartPlayer(
      container,
      {
        unitId: this.unitId,
        chapterId: this.chapterId,
        partId: this.partId,
        code: this.code,
        estimatedMinutes: this.estimatedMinutes,
        script,
        beats: [b31AiOrNot],
      },
      options
    );
  },
};
