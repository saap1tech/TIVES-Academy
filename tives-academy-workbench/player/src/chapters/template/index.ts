import starterEn from '../../../../content/template/parts/p0-starter.en.json';
import starterFr from '../../../../content/template/parts/p0-starter.fr.json';
import { createPartPlayer } from '../../engine/director';
import type { Locale, PartDefinition, PartScript } from '../../engine/types';
import { b1Welcome } from './b1_welcome';
import { b2Interactive } from './b2_interactive';

const SCRIPTS: Record<Locale, PartScript> = {
  en: starterEn as PartScript,
  fr: starterFr as PartScript,
};

export const starterPart: PartDefinition = {
  unitId: 'ai-foundations',
  chapterId: 'template',
  partId: 'p0-starter',
  code: '0.0',
  title: 'Engine Starter',
  estimatedMinutes: 1,
  locales: ['en', 'fr'],
  loadScript(locale: Locale): PartScript {
    return SCRIPTS[locale] ?? SCRIPTS.en;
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
        beats: [b1Welcome, b2Interactive],
      },
      options
    );
  },
};
