import gsap from 'gsap';
import { svgEl } from '../../engine/svg';
import type { BeatDefinition, SliceRunHandle } from '../../engine/types';
import { s1CarWash } from './slices/b2_3/s1_car_wash';
import { s2ConfidentBluff } from './slices/b2_3/s2_confident_bluff';
import { s3ElizaNarrowAgi } from './slices/b2_3/s3_eliza_narrow_agi';
import type { SliceInstance } from './slices/types';

async function waitAnimIfActive(run: SliceRunHandle, anim: gsap.core.Animation | void | null): Promise<void> {
  if (anim && anim instanceof gsap.core.Timeline && anim.isActive() && anim.progress() < 0.999) {
    await run.waitTimeline(anim);
  }
}

/**
 * Beat 2.3 (`b3-fluency-vs-understanding`) — Ratified picks: A · B · A
 */
export const b23FluencyVsUnderstanding: BeatDefinition = {
  id: 'b3-fluency-vs-understanding',
  code: '2.3',
  title: 'Where Fluency Breaks: Narrow AI vs. General AI',
  type: 'narrative',
  mount(ctx) {
    const rootG = svgEl('g', { class: 'ch01-b23' }, ctx.root);
    const s1Host = svgEl('g', { opacity: 0 }, rootG);
    const s2Host = svgEl('g', { opacity: 0 }, rootG);
    const s3Host = svgEl('g', { opacity: 0 }, rootG);
    const getCueText = (cueId: string) => ctx.getCue(cueId)?.text ?? '';

    let activeTrackAnim: SliceRunHandle['trackAnim'] | null = null;
    const proxyTrackAnim: SliceRunHandle['trackAnim'] = (anim) =>
      activeTrackAnim ? activeTrackAnim(anim) : anim;

    const s1Inst: SliceInstance = s1CarWash.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s1Host,
      uid: `${ctx.uid}-b23s1`,
      variant: 'a',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
    });

    const s2Inst: SliceInstance = s2ConfidentBluff.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s2Host,
      uid: `${ctx.uid}-b23s2`,
      variant: 'b',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
    });

    const s3Inst: SliceInstance = s3ElizaNarrowAgi.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s3Host,
      uid: `${ctx.uid}-b23s3`,
      variant: 'a',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
    });

    const showOnlyHost = (target: SVGGElement | null) => {
      for (const h of [s1Host, s2Host, s3Host]) {
        gsap.set(h, { opacity: h === target ? 1 : 0 });
      }
    };

    const reset = () => {
      activeTrackAnim = null;
      s1Inst.snap?.();
      s2Inst.snap?.();
      s3Inst.snap?.();
      showOnlyHost(null);
    };

    reset();

    return {
      slices: [
        {
          id: 'b23-s1-car-wash',
          title: 'Probe 1 · Car Wash 50m Trap',
          snap() {
            activeTrackAnim = null;
            s2Inst.snap?.();
            s3Inst.snap?.();
            s1Inst.snap?.();
            showOnlyHost(s1Host);
          },
          async play(run) {
            activeTrackAnim = run.trackAnim;
            let lastAnim: gsap.core.Animation | void = undefined;
            const spoke = await run.speakCue('ch01-2.3-car-wash', {
              pauseAfterMs: 420,
              onMarker: {
                prompt: () => {
                  lastAnim = s1Inst.enterPhase?.('prompt');
                },
                odds: () => {
                  lastAnim = s1Inst.enterPhase?.('odds');
                },
                missing: () => {
                  lastAnim = s1Inst.enterPhase?.('missing');
                },
                streamWalk: () => {
                  lastAnim = s1Inst.enterPhase?.('streamWalk');
                },
                punchline: () => {
                  lastAnim = s1Inst.enterPhase?.('punchline');
                },
                stranded: () => {
                  lastAnim = s1Inst.enterPhase?.('stranded');
                },
              },
            });
            if (!spoke || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);
          },
        },
        {
          id: 'b23-s2-bluff',
          title: 'Probe 2 · The Confident Bluff',
          snap() {
            activeTrackAnim = null;
            s1Inst.snap?.();
            s3Inst.snap?.();
            s2Inst.snap?.();
            showOnlyHost(s2Host);
          },
          async play(run) {
            activeTrackAnim = run.trackAnim;
            let lastAnim: gsap.core.Animation | void = undefined;
            const spoke = await run.speakCue('ch01-2.3-bluff', {
              pauseAfterMs: 420,
              onMarker: {
                intro: () => {
                  lastAnim = s2Inst.enterPhase?.('intro');
                },
                stream: () => {
                  lastAnim = s2Inst.enterPhase?.('stream');
                },
                interplay: () => {
                  lastAnim = s2Inst.enterPhase?.('interplay');
                },
                fluency: () => {
                  lastAnim = s2Inst.enterPhase?.('fluency');
                },
                grounding: () => {
                  lastAnim = s2Inst.enterPhase?.('grounding');
                },
              },
            });
            if (!spoke || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);
          },
        },
        {
          id: 'b23-s3-narrow-agi',
          title: 'Narrow AI vs. General AI (AGI)',
          snap() {
            activeTrackAnim = null;
            s1Inst.snap?.();
            s2Inst.snap?.();
            s3Inst.snap?.();
            showOnlyHost(s3Host);
          },
          async play(run) {
            activeTrackAnim = run.trackAnim;
            let lastAnim: gsap.core.Animation | void = undefined;
            const spoke = await run.speakCue('ch01-2.3-narrow-vs-agi', {
              pauseAfterMs: 450,
              onMarker: {
                narrow: () => {
                  lastAnim = s3Inst.enterPhase?.('narrow');
                },
                agi: () => {
                  lastAnim = s3Inst.enterPhase?.('agi');
                },
                close: () => {
                  lastAnim = s3Inst.enterPhase?.('close');
                },
              },
            });
            if (!spoke || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);
          },
        },
      ],
      reset,
      destroy() {
        reset();
        s1Inst.destroy();
        s2Inst.destroy();
        s3Inst.destroy();
        rootG.remove();
      },
    };
  },
};
