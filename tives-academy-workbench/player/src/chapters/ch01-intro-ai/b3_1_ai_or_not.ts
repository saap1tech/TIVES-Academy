import gsap from 'gsap';
import { svgEl } from '../../engine/svg';
import type { BeatDefinition, SliceRunHandle } from '../../engine/types';
import { s1SetupZones } from './slices/b3_1/s1_setup_zones';
import { s2ElevenCardLab } from './slices/b3_1/s2_eleven_card_lab';
import { s3GpsPayoffClose } from './slices/b3_1/s3_gps_payoff_close';
import type { SliceInstance } from './slices/types';

interface LabCompleteDetail {
  correctCount: number;
  gpsChoice: string;
}

async function waitAnimIfActive(run: SliceRunHandle, anim: gsap.core.Animation | void | null): Promise<void> {
  if (anim && anim instanceof gsap.core.Timeline && anim.isActive() && anim.progress() < 0.999) {
    await run.waitTimeline(anim);
  }
}

/**
 * Beat 3.1 (`b1-ai-or-not`) — Ratified picks: B · A · B
 * - S1: Variant B (Nested Rings + Not AI Outside)
 * - S2: Variant A (Open Center Focus Card + 5 Zone Docks Below, 11 cards + GPS curveball)
 * - S3: Variant B (Side-by-Side Under-the-Hood Split → Horizon Close)
 */
export const b31AiOrNot: BeatDefinition = {
  id: 'b1-ai-or-not',
  code: '3.1',
  title: '"AI or Not?" Categorization Lab',
  type: 'interactive',
  mount(ctx) {
    const rootG = svgEl('g', { class: 'ch01-b31' }, ctx.root);
    const s1Host = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, rootG);
    const s2Host = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, rootG);
    const s3Host = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, rootG);

    const getCueText = (cueId: string) => ctx.getCue(cueId)?.text ?? '';

    let activeTrackAnim: SliceRunHandle['trackAnim'] | null = null;
    const proxyTrackAnim: SliceRunHandle['trackAnim'] = (anim) =>
      activeTrackAnim ? activeTrackAnim(anim) : anim;

    const s1Inst: SliceInstance = s1SetupZones.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s1Host,
      uid: `${ctx.uid}-b31s1`,
      variant: 'b',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
    });

    const s2Inst: SliceInstance = s2ElevenCardLab.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s2Host,
      uid: `${ctx.uid}-b31s2`,
      variant: 'a',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
    });

    const s3Inst: SliceInstance = s3GpsPayoffClose.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s3Host,
      uid: `${ctx.uid}-b31s3`,
      variant: 'b',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
    });

    let awaitingResolve: ((detail: LabCompleteDetail) => void) | null = null;

    const onLabComplete = (evt: Event) => {
      const detail = (evt as CustomEvent<LabCompleteDetail>).detail;
      ctx.resumeIfPaused();
      if (awaitingResolve) {
        const fn = awaitingResolve;
        awaitingResolve = null;
        fn(detail ?? { correctCount: 0, gpsChoice: 'none' });
      }
    };
    s2Host.addEventListener('ta-ch01-b31-complete', onLabComplete);

    const clearPendingInteraction = () => {
      s2Inst.enterPhase?.('deactivate');
      if (awaitingResolve) {
        const fn = awaitingResolve;
        awaitingResolve = null;
        fn({ correctCount: 0, gpsChoice: 'none' });
      }
    };

    const showOnlyHost = (target: SVGGElement | null) => {
      for (const h of [s1Host, s2Host, s3Host]) {
        gsap.set(h, { opacity: h === target ? 1 : 0 });
        h.setAttribute('pointer-events', h === target && h === s2Host ? 'auto' : 'none');
      }
    };

    const reset = () => {
      activeTrackAnim = null;
      clearPendingInteraction();
      s1Inst.snap?.();
      s2Inst.snap?.();
      s3Inst.snap?.();
      showOnlyHost(null);
    };

    reset();

    return {
      slices: [
        {
          id: 'b31-s1-setup',
          title: 'The 5-Zone Capstone Map',
          snap() {
            activeTrackAnim = null;
            clearPendingInteraction();
            s2Inst.snap?.();
            s3Inst.snap?.();
            s1Inst.snap?.();
            showOnlyHost(s1Host);
          },
          async play(run) {
            activeTrackAnim = run.trackAnim;
            let lastAnim: gsap.core.Animation | void = undefined;
            const spoke = await run.speakCue('ch01-3.1-setup', {
              pauseAfterMs: 220,
              onMarker: {
                intro: () => {
                  lastAnim = s1Inst.enterPhase?.('intro');
                },
                notAi: () => {
                  lastAnim = s1Inst.enterPhase?.('notAi');
                },
                symbolic: () => {
                  lastAnim = s1Inst.enterPhase?.('symbolic');
                },
                ml: () => {
                  lastAnim = s1Inst.enterPhase?.('ml');
                },
                dl: () => {
                  lastAnim = s1Inst.enterPhase?.('dl');
                },
                genai: () => {
                  lastAnim = s1Inst.enterPhase?.('genai');
                },
                prompt: () => {
                  lastAnim = s1Inst.enterPhase?.('prompt');
                },
              },
            });
            if (!spoke || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);
          },
        },
        {
          id: 'b31-s2-lab',
          title: '11-Card Categorization Lab',
          interactive: true,
          snap() {
            activeTrackAnim = null;
            clearPendingInteraction();
            s1Inst.snap?.();
            s3Inst.snap?.();
            s2Inst.snap?.();
            showOnlyHost(s2Host);
          },
          async play(run) {
            activeTrackAnim = run.trackAnim;
            s2Host.setAttribute('pointer-events', 'auto');
            s2Inst.enterPhase?.('activate');
            run.setInteractiveCue(true);

            const labResult = await new Promise<LabCompleteDetail>((resolve) => {
              awaitingResolve = resolve;
              run.signal.addEventListener(
                'abort',
                () => {
                  s2Inst.enterPhase?.('deactivate');
                  if (awaitingResolve === resolve) awaitingResolve = null;
                  resolve({ correctCount: 0, gpsChoice: 'none' });
                },
                { once: true }
              );
            });
            if (!run.isCurrent()) return;

            s2Inst.enterPhase?.('deactivate');
            run.setInteractiveCue(false);
            s2Host.setAttribute('pointer-events', 'none');
            ctx.hostBridge.reportScore({
              unitId: 'ai-foundations',
              chapterId: ctx.script.chapterId,
              partId: ctx.script.partId,
              score: labResult.correctCount,
              maxScore: 10,
            });
          },
        },
        {
          id: 'b31-s3-payoff',
          title: 'GPS Payoff & Chapter Close',
          snap() {
            activeTrackAnim = null;
            clearPendingInteraction();
            s1Inst.snap?.();
            s2Inst.snap?.();
            s3Inst.snap?.();
            showOnlyHost(s3Host);
          },
          async play(run) {
            activeTrackAnim = run.trackAnim;
            let lastAnim: gsap.core.Animation | void = undefined;
            const spokePayoff = await run.speakCue('ch01-3.1-curveball-landing', {
              pauseAfterMs: 380,
              onMarker: {
                header: () => {
                  lastAnim = s3Inst.enterPhase?.('header');
                },
                notAiPanel: () => {
                  lastAnim = s3Inst.enterPhase?.('notAiPanel');
                },
                mlPanel: () => {
                  lastAnim = s3Inst.enterPhase?.('mlPanel');
                },
                bridge: () => {
                  lastAnim = s3Inst.enterPhase?.('bridge');
                },
                verdict: () => {
                  lastAnim = s3Inst.enterPhase?.('verdict');
                },
              },
            });
            if (!spokePayoff || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);

            lastAnim = undefined;
            const spokeClose = await run.speakCue('ch01-3.1-chapter-close', {
              pauseAfterMs: 450,
              onMarker: {
                close: () => {
                  lastAnim = s3Inst.enterPhase?.('close');
                },
                horizon: () => {
                  lastAnim = s3Inst.enterPhase?.('horizon');
                },
              },
            });
            if (!spokeClose || !run.isCurrent()) return;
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
        s2Host.removeEventListener('ta-ch01-b31-complete', onLabComplete);
        rootG.remove();
      },
    };
  },
};
