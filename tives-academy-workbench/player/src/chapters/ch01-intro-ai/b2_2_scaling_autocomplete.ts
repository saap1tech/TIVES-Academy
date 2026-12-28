import gsap from 'gsap';
import { svgEl } from '../../engine/svg';
import type { BeatDefinition, SliceRunHandle } from '../../engine/types';
import { s1TokenLoop } from './slices/b2_2/s1_token_loop';
import { s2ScaleSmallMed } from './slices/b2_2/s2_scale_small_med';
import { s3ScaleLarge } from './slices/b2_2/s3_scale_large';
import type { SliceInstance } from './slices/types';

async function waitAnimIfActive(run: SliceRunHandle, anim: gsap.core.Animation | void | null): Promise<void> {
  if (anim && anim instanceof gsap.core.Timeline && anim.isActive() && anim.progress() < 0.999) {
    await run.waitTimeline(anim);
  }
}

/**
 * Beat 2.2 (`b2-scaling-autocomplete`) — Ratified picks: A · B · B
 */
export const b22ScalingAutocomplete: BeatDefinition = {
  id: 'b2-scaling-autocomplete',
  code: '2.2',
  title: 'Scaling Up Autocomplete',
  type: 'narrative',
  mount(ctx) {
    const rootG = svgEl('g', { class: 'ch01-b22' }, ctx.root);
    const s1Host = svgEl('g', { opacity: 0 }, rootG);
    const s2Host = svgEl('g', { opacity: 0 }, rootG);
    const s3Host = svgEl('g', { opacity: 0 }, rootG);
    const getCueText = (cueId: string) => ctx.getCue(cueId)?.text ?? '';

    let activeTrackAnim: SliceRunHandle['trackAnim'] | null = null;
    const proxyTrackAnim: SliceRunHandle['trackAnim'] = (anim) =>
      activeTrackAnim ? activeTrackAnim(anim) : anim;

    const s1Inst: SliceInstance = s1TokenLoop.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s1Host,
      uid: `${ctx.uid}-b22s1`,
      variant: 'a',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
    });

    const s2Inst: SliceInstance = s2ScaleSmallMed.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s2Host,
      uid: `${ctx.uid}-b22s2`,
      variant: 'b',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
    });

    const s3Inst: SliceInstance = s3ScaleLarge.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s3Host,
      uid: `${ctx.uid}-b22s3`,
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
          id: 'b22-s1-token-loop',
          title: 'Next-Token Prediction Loop',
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
            const spoke = await run.speakCue('ch01-2.2-setup', {
              pauseAfterMs: 350,
              onMarker: {
                prompt: () => {
                  lastAnim = s1Inst.enterPhase?.('prompt');
                },
                panel: () => {
                  lastAnim = s1Inst.enterPhase?.('panel');
                },
                loop: () => {
                  lastAnim = s1Inst.enterPhase?.('loop');
                },
              },
            });
            if (!spoke || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);
          },
        },
        {
          id: 'b22-s2-small-med',
          title: 'Small (3B) → Medium (9B)',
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
            const spokeSmall = await run.speakCue('ch01-2.2-small', {
              pauseAfterMs: 380,
              onMarker: {
                smallStart: () => {
                  lastAnim = s2Inst.enterPhase?.('smallStart');
                },
                smallStream: () => {
                  lastAnim = s2Inst.enterPhase?.('smallStream');
                },
                smallVerdict: () => {
                  lastAnim = s2Inst.enterPhase?.('smallVerdict');
                },
              },
            });
            if (!spokeSmall || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);

            lastAnim = undefined;
            const spokeMed = await run.speakCue('ch01-2.2-medium', {
              pauseAfterMs: 380,
              onMarker: {
                medStart: () => {
                  lastAnim = s2Inst.enterPhase?.('medStart');
                },
                medStream: () => {
                  lastAnim = s2Inst.enterPhase?.('medStream');
                },
                medVerdict: () => {
                  lastAnim = s2Inst.enterPhase?.('medVerdict');
                },
              },
            });
            if (!spokeMed || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);
          },
        },
        {
          id: 'b22-s3-large',
          title: 'Large (70B) & Scale Ladder',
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
            const spokeLarge = await run.speakCue('ch01-2.2-large', {
              pauseAfterMs: 420,
              onMarker: {
                ladder: () => {
                  lastAnim = s3Inst.enterPhase?.('ladder');
                },
                stream: () => {
                  lastAnim = s3Inst.enterPhase?.('stream');
                },
                sameEngine: () => {
                  lastAnim = s3Inst.enterPhase?.('sameEngine');
                },
              },
            });
            if (!spokeLarge || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);

            const handoffAnim = s3Inst.enterPhase?.('handoff');
            const spokeHandoff = await run.speakCue('ch01-2.2-handoff', { pauseAfterMs: 450 });
            if (!spokeHandoff || !run.isCurrent()) return;
            await waitAnimIfActive(run, handoffAnim);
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
