import gsap from 'gsap';
import { prepStrokeDraw, svgEl, svgText } from '../../engine/svg';
import { THEME } from '../../engine/theme';
import type { BeatDefinition, SliceRunHandle } from '../../engine/types';

const { colors, fonts } = THEME;

async function waitIfActive(run: SliceRunHandle, tl: gsap.core.Timeline | null): Promise<void> {
  if (tl && tl.isActive() && tl.progress() < 0.999) {
    await run.waitTimeline(tl);
  }
}

/**
 * Starter Beat 1 (Narrative):
 * Reference implementation using granular `slices[]`, deterministic `snap()`,
 * inline `[[markerId]]` sync, and wrapper/inner SVG groups (never mixing static
 * SVG `transform` with GSAP `x`/`y`).
 */
export const b1Welcome: BeatDefinition = {
  id: 'b1-welcome',
  code: '0.1',
  title: 'Welcome',
  type: 'narrative',
  mount(ctx) {
    const g = svgEl('g', { class: 'tpl-b1' }, ctx.root);

    const kicker = svgText(
      ctx.t('stage.kicker', 'TIVES ACADEMY · ENGINE STARTER'),
      {
        x: 960,
        y: 230,
        'text-anchor': 'middle',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 18,
        'font-weight': 600,
        'letter-spacing': '0.14em',
      },
      g
    );

    const headline = svgText(
      ctx.t('stage.headline', 'Minimal interactive stage, ready to build.'),
      {
        x: 960,
        y: 312,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.display,
        'font-size': 56,
        'font-weight': 700,
        'letter-spacing': '-0.03em',
      },
      g
    );

    const subhead = svgText(
      ctx.t(
        'stage.subhead',
        'Pure 16:9 SVG canvas with pause-aware narration and modular beats.'
      ),
      {
        x: 960,
        y: 368,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 24,
        'font-weight': 500,
      },
      g
    );

    // Hierarchy diagram: Unit -> Chapter -> Part -> Beat
    const diagram = svgEl('g', { class: 'tpl-hierarchy', 'data-target': 'hierarchy-diagram' }, g);

    const nodesMeta = [
      { key: 'stage.node.unit', fallback: 'Unit', accent: colors.textPrimary, soft: colors.surface },
      { key: 'stage.node.chapter', fallback: 'Chapter', accent: colors.cobalt, soft: colors.cobaltSoft },
      { key: 'stage.node.part', fallback: 'Part', accent: colors.violet, soft: colors.violetSoft },
      { key: 'stage.node.beat', fallback: 'Beat', accent: colors.teal, soft: colors.tealSoft },
    ];

    const cardW = 280;
    const cardH = 128;
    const gap = 86;
    const totalW = nodesMeta.length * cardW + (nodesMeta.length - 1) * gap;
    const startX = (1920 - totalW) / 2;
    const cardY = 530;

    const connectors: SVGPathElement[] = [];
    const cardInners: SVGGElement[] = [];

    nodesMeta.forEach((meta, i) => {
      const x = startX + i * (cardW + gap);

      if (i > 0) {
        const prevRight = x - gap;
        const midY = cardY + cardH / 2;
        const conn = svgEl(
          'path',
          {
            d: `M ${prevRight + 14} ${midY} L ${x - 14} ${midY}`,
            fill: 'none',
            stroke: colors.borderStrong,
            'stroke-width': 2.5,
            'stroke-linecap': 'round',
          },
          diagram
        );
        connectors.push(conn);
      }

      const cardWrap = svgEl('g', { transform: `translate(${x}, ${cardY})` }, diagram);
      const card = svgEl('g', {}, cardWrap);
      svgEl(
        'rect',
        {
          x: 0,
          y: 0,
          width: cardW,
          height: cardH,
          rx: 16,
          fill: '#FFFFFF',
          stroke: colors.border,
          'stroke-width': 1.8,
        },
        card
      );
      svgEl('circle', { cx: 34, cy: cardH / 2, r: 14, fill: meta.soft }, card);
      svgEl('circle', { cx: 34, cy: cardH / 2, r: 5.5, fill: meta.accent }, card);
      svgText(
        `0${i + 1}`,
        {
          x: 64,
          y: cardH / 2 - 10,
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 15,
          'font-weight': 600,
        },
        card
      );
      svgText(
        ctx.t(meta.key, meta.fallback),
        {
          x: 64,
          y: cardH / 2 + 20,
          fill: colors.textPrimary,
          'font-family': fonts.ui,
          'font-size': 28,
          'font-weight': 600,
          'letter-spacing': '-0.02em',
        },
        card
      );
      cardInners.push(card);
    });

    const killAll = () => {
      gsap.killTweensOf([kicker, headline, subhead, ...cardInners, ...connectors]);
    };

    const reset = () => {
      killAll();
      gsap.set([kicker, headline, subhead], { opacity: 0, y: 18 });
      gsap.set(cardInners, { opacity: 0, y: 20 });
      connectors.forEach((conn) => {
        prepStrokeDraw(conn);
        gsap.set(conn, { opacity: 0.9, stroke: colors.borderStrong });
      });
    };

    reset();

    return {
      slices: [
        {
          id: 'tpl-s1-intro',
          title: 'Modular Stage',
          snap() {
            killAll();
            gsap.set([kicker, headline, subhead], { opacity: 1, y: 0 });
            gsap.set(cardInners, { opacity: 0, y: 20 });
            connectors.forEach((conn) => {
              prepStrokeDraw(conn);
              gsap.set(conn, { opacity: 0.9, stroke: colors.borderStrong });
            });
          },
          async play(run) {
            let lastTl: gsap.core.Timeline | null = null;
            const spoke = await run.speakCue('tpl-0.1-intro', {
              pauseAfterMs: 450,
              onMarker: {
                title: () => {
                  const tl = gsap.timeline();
                  tl.fromTo(kicker, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.42, ease: 'power3.out' }, 0)
                    .fromTo(headline, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, 0.1)
                    .fromTo(subhead, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, 0.22);
                  lastTl = run.trackAnim(tl);
                },
                cards: () => {
                  const tl = gsap.timeline();
                  tl.to(cardInners, {
                    opacity: 1,
                    y: 0,
                    duration: 0.48,
                    stagger: 0.12,
                    ease: 'back.out(1.25)',
                  });
                  lastTl = run.trackAnim(tl);
                },
              },
            });
            if (!spoke || !run.isCurrent()) return;
            await waitIfActive(run, lastTl);
          },
        },
        {
          id: 'tpl-s2-flow',
          title: 'Synchronized Flow',
          snap() {
            killAll();
            gsap.set([kicker, headline, subhead], { opacity: 1, y: 0 });
            gsap.set(cardInners, { opacity: 1, y: 0 });
            connectors.forEach((conn) => {
              prepStrokeDraw(conn);
              gsap.set(conn, { opacity: 0.9, stroke: colors.borderStrong });
            });
          },
          async play(run) {
            let lastTl: gsap.core.Timeline | null = null;
            const spoke = await run.speakCue('tpl-0.1-flow', {
              pauseAfterMs: 500,
              onMarker: {
                connect: () => {
                  const tl = gsap.timeline();
                  connectors.forEach((conn, idx) => {
                    tl.to(
                      conn,
                      {
                        strokeDashoffset: 0,
                        stroke: colors.cobalt,
                        duration: 0.42,
                        ease: 'power2.out',
                      },
                      idx * 0.18
                    );
                  });
                  lastTl = run.trackAnim(tl);
                },
              },
            });
            if (!spoke || !run.isCurrent()) return;
            await waitIfActive(run, lastTl);
          },
        },
      ],
      reset,
      destroy() {
        killAll();
        g.remove();
      },
    };
  },
};
