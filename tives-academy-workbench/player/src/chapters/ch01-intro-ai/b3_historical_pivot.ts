import gsap from 'gsap';
import { svgEl } from '../../engine/svg';
import type { BeatDefinition, SliceRunHandle } from '../../engine/types';
import { s1DeepBlue } from './slices/b3/s1_deep_blue';
import { s2Moravec } from './slices/b3/s2_moravec';
import { s3PipelineFlip } from './slices/b3/s3_pipeline_flip';
import type { SliceInstance } from './slices/types';

async function waitAnimIfActive(run: SliceRunHandle, anim: gsap.core.Animation | void | null): Promise<void> {
  if (anim && anim instanceof gsap.core.Timeline && anim.isActive() && anim.progress() < 0.999) {
    await run.waitTimeline(anim);
  }
}

/**
 * Beat 1.3 (`b3-historical-pivot`) — Ratified picks:
 * - S1: Variant B (Closed Grid → Downward Symbolic Tree)
 * - S2: Variant A (Calm Contrast Split — Chess vs. Everyday Perception)
 * - S3: Variant B (Two-Pillar Settle for Part 1.2)
 */
export const b3HistoricalPivot: BeatDefinition = {
  id: 'b3-historical-pivot',
  code: '1.3',
  title: 'Chess vs. Perception: The Historical Pivot',
  type: 'narrative',
  mount(ctx) {
    const rootG = svgEl('g', { class: 'ch01-b3' }, ctx.root);
    const s1Host = svgEl('g', { opacity: 0 }, rootG);
    const s2Host = svgEl('g', { opacity: 0 }, rootG);
    const s3Host = svgEl('g', { opacity: 0 }, rootG);

    const getCueText = (cueId: string) => ctx.getCue(cueId)?.text ?? '';

    let activeTrackAnim: SliceRunHandle['trackAnim'] | null = null;
    const proxyTrackAnim: SliceRunHandle['trackAnim'] = (anim) =>
      activeTrackAnim ? activeTrackAnim(anim) : anim;

    const s1Inst: SliceInstance = s1DeepBlue.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s1Host,
      uid: `${ctx.uid}-b3s1`,
      variant: 'b',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
    });

    const s2Inst: SliceInstance = s2Moravec.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s2Host,
      uid: `${ctx.uid}-b3s2`,
      variant: 'a',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
    });

    const s3Inst: SliceInstance = s3PipelineFlip.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s3Host,
      uid: `${ctx.uid}-b3s3`,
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
          id: 'b3-s1-deep-blue',
          title: '1997 Deep Blue · Symbolic AI',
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
            const spoke = await run.speakCue('ch01-1.3-deep-blue', {
              pauseAfterMs: 380,
              onMarker: {
                board: () => {
                  lastAnim = s1Inst.enterPhase?.('board');
                },
                closedWorld: () => {
                  lastAnim = s1Inst.enterPhase?.('closedWorld');
                },
                searchTree: () => {
                  lastAnim = s1Inst.enterPhase?.('searchTree');
                },
                bestMove: () => {
                  lastAnim = s1Inst.enterPhase?.('bestMove');
                },
                anchor: () => {
                  lastAnim = s1Inst.enterPhase?.('anchor');
                },
              },
            });
            if (!spoke || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);
          },
        },
        {
          id: 'b3-s2-moravec',
          title: "Moravec's Paradox",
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
            const spoke = await run.speakCue('ch01-1.3-moravec', {
              pauseAfterMs: 380,
              onMarker: {
                chess: () => {
                  lastAnim = s2Inst.enterPhase?.('chess');
                },
                handwriting: () => {
                  lastAnim = s2Inst.enterPhase?.('handwriting');
                },
                face: () => {
                  lastAnim = s2Inst.enterPhase?.('face');
                },
                speech: () => {
                  lastAnim = s2Inst.enterPhase?.('speech');
                },
                paradox: () => {
                  lastAnim = s2Inst.enterPhase?.('paradox');
                },
                chessTag: () => {
                  lastAnim = s2Inst.enterPhase?.('chessTag');
                },
                perceptionTag: () => {
                  lastAnim = s2Inst.enterPhase?.('perceptionTag');
                },
              },
            });
            if (!spoke || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);
          },
        },
        {
          id: 'b3-s3-pipeline-flip',
          title: 'Statistical Induction & The Great Divide',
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
            const spokeInd = await run.speakCue('ch01-1.3-statistical-induction', {
              pauseAfterMs: 420,
              onMarker: {
                explicit: () => {
                  lastAnim = s3Inst.enterPhase?.('explicit');
                },
                pivot: () => {
                  lastAnim = s3Inst.enterPhase?.('pivot');
                },
                examples: () => {
                  lastAnim = s3Inst.enterPhase?.('examples');
                },
                pattern: () => {
                  lastAnim = s3Inst.enterPhase?.('pattern');
                },
                approx: () => {
                  lastAnim = s3Inst.enterPhase?.('approx');
                },
              },
            });
            if (!spokeInd || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);

            lastAnim = undefined;
            const spokeHandoff = await run.speakCue('ch01-1.3-handoff', {
              pauseAfterMs: 450,
              onMarker: {
                leftPulse: () => {
                  lastAnim = s3Inst.enterPhase?.('leftPulse');
                },
                rightPulse: () => {
                  lastAnim = s3Inst.enterPhase?.('rightPulse');
                },
              },
            });
            if (!spokeHandoff || !run.isCurrent()) return;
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
