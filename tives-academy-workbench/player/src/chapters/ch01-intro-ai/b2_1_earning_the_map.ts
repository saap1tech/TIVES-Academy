import gsap from 'gsap';
import { svgEl } from '../../engine/svg';
import type { BeatDefinition, SliceRunHandle } from '../../engine/types';
import { s1AiToMl } from './slices/b2_1/s1_ai_to_ml';
import { s2DeepLearning } from './slices/b2_1/s2_deep_learning';
import { s3GenaiAndSegue } from './slices/b2_1/s3_genai_and_segue';
import type { SliceInstance } from './slices/types';

async function waitAnimIfActive(run: SliceRunHandle, anim: gsap.core.Animation | void | null): Promise<void> {
  if (anim && anim instanceof gsap.core.Timeline && anim.isActive() && anim.progress() < 0.999) {
    await run.waitTimeline(anim);
  }
}

/**
 * Beat 2.1 (`b1-earning-the-map`) — Ratified picks: A · B · B
 */
export const b21EarningTheMap: BeatDefinition = {
  id: 'b1-earning-the-map',
  code: '2.1',
  title: 'Climbing the Layers: Earning the Map',
  type: 'narrative',
  mount(ctx) {
    const rootG = svgEl('g', { class: 'ch01-b21' }, ctx.root);
    const s1Host = svgEl('g', { opacity: 0 }, rootG);
    const s2Host = svgEl('g', { opacity: 0 }, rootG);
    const s3Host = svgEl('g', { opacity: 0 }, rootG);
    const getCueText = (cueId: string) => ctx.getCue(cueId)?.text ?? '';

    let activeTrackAnim: SliceRunHandle['trackAnim'] | null = null;
    const proxyTrackAnim: SliceRunHandle['trackAnim'] = (anim) =>
      activeTrackAnim ? activeTrackAnim(anim) : anim;

    const s1Inst: SliceInstance = s1AiToMl.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s1Host,
      uid: `${ctx.uid}-b21s1`,
      variant: 'a',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
    });

    const s2Inst: SliceInstance = s2DeepLearning.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s2Host,
      uid: `${ctx.uid}-b21s2`,
      variant: 'b',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
    });

    const s3Inst: SliceInstance = s3GenaiAndSegue.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s3Host,
      uid: `${ctx.uid}-b21s3`,
      variant: 'b',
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
          id: 'b21-s1-ai-ml',
          title: 'Symbolic AI → Machine Learning',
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
            const spokeSym = await run.speakCue('ch01-2.1-framing-symbolic', {
              pauseAfterMs: 380,
              onMarker: {
                axis: () => {
                  lastAnim = s1Inst.enterPhase?.('axis');
                },
                symbolic: () => {
                  lastAnim = s1Inst.enterPhase?.('symbolic');
                },
              },
            });
            if (!spokeSym || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);

            lastAnim = undefined;
            const spokeMl = await run.speakCue('ch01-2.1-machine-learning', {
              pauseAfterMs: 400,
              onMarker: {
                mlRing: () => {
                  lastAnim = s1Inst.enterPhase?.('mlRing');
                },
                clues: () => {
                  lastAnim = s1Inst.enterPhase?.('clues');
                },
                clueSender: () => {
                  lastAnim = s1Inst.enterPhase?.('clueSender');
                },
                clueLinks: () => {
                  lastAnim = s1Inst.enterPhase?.('clueLinks');
                },
                clueWords: () => {
                  lastAnim = s1Inst.enterPhase?.('clueWords');
                },
                pastEmails: () => {
                  lastAnim = s1Inst.enterPhase?.('pastEmails');
                },
                exCoworker: () => {
                  lastAnim = s1Inst.enterPhase?.('exCoworker');
                },
                exStranger: () => {
                  lastAnim = s1Inst.enterPhase?.('exStranger');
                },
              },
            });
            if (!spokeMl || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);
          },
        },
        {
          id: 'b21-s2-deep-learning',
          title: 'Deep Learning Layers',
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
            const spokeDl = await run.speakCue('ch01-2.1-deep-learning', {
              pauseAfterMs: 420,
              onMarker: {
                pixels: () => {
                  lastAnim = s2Inst.enterPhase?.('pixels');
                },
                stackTitle: () => {
                  lastAnim = s2Inst.enterPhase?.('stackTitle');
                },
                edges: () => {
                  lastAnim = s2Inst.enterPhase?.('edges');
                },
                shapes: () => {
                  lastAnim = s2Inst.enterPhase?.('shapes');
                },
                decision: () => {
                  lastAnim = s2Inst.enterPhase?.('decision');
                },
                deep: () => {
                  lastAnim = s2Inst.enterPhase?.('deep');
                },
              },
            });
            if (!spokeDl || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);
          },
        },
        {
          id: 'b21-s3-genai-segue',
          title: 'Generative AI & Autocomplete Segue',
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
            const spokeGen = await run.speakCue('ch01-2.1-genai-llms', {
              pauseAfterMs: 420,
              onMarker: {
                breadcrumb: () => {
                  lastAnim = s3Inst.enterPhase?.('breadcrumb');
                },
                diffStart: () => {
                  lastAnim = s3Inst.enterPhase?.('diffStart');
                },
                diffClear: () => {
                  lastAnim = s3Inst.enterPhase?.('diffClear');
                },
                diffDone: () => {
                  lastAnim = s3Inst.enterPhase?.('diffDone');
                },
                arStart: () => {
                  lastAnim = s3Inst.enterPhase?.('arStart');
                },
                arNext: () => {
                  lastAnim = s3Inst.enterPhase?.('arNext');
                },
                arLoop: () => {
                  lastAnim = s3Inst.enterPhase?.('arLoop');
                },
              },
            });
            if (!spokeGen || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);

            lastAnim = undefined;
            const spokeSegue = await run.speakCue('ch01-2.1-autocomplete-segue', {
              pauseAfterMs: 450,
              onMarker: {
                segue: () => {
                  lastAnim = s3Inst.enterPhase?.('segue');
                },
              },
            });
            if (!spokeSegue || !run.isCurrent()) return;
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
