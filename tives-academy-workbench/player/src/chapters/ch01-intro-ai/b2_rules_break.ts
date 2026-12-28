import gsap from 'gsap';
import { svgEl } from '../../engine/svg';
import type { BeatDefinition, SliceRunHandle } from '../../engine/types';
import { s1Problem } from './slices/b2/s1_problem';
import { s2SpamLab } from './slices/b2/s2_spam_lab';
import { s3WallPolanyi } from './slices/b2/s3_wall_polanyi';
import type { SliceInstance } from './slices/types';

interface SpamLabResult {
  correct: number;
  falsePositives: number;
  missedSpam: number;
}

async function waitAnimIfActive(run: SliceRunHandle, anim: gsap.core.Animation | void | null): Promise<void> {
  if (anim && anim instanceof gsap.core.Timeline && anim.isActive() && anim.progress() < 0.999) {
    await run.waitTimeline(anim);
  }
}

/**
 * Beat 1.2 (`b2-rules-break`) — Ratified picks:
 * - S1: Variant B (Clean Inbox Split & Rule Switches)
 * - S2: Variant A (Top Switch Strip + Two Open Columns, single Continue CTA)
 * - S3: Variant A (Whack-a-Mole Wall → Clean Term Reveal)
 */
export const b2RulesBreak: BeatDefinition = {
  id: 'b2-rules-break',
  code: '1.2',
  title: 'Explicit Specification Hits a Wall',
  type: 'interactive',
  mount(ctx) {
    const rootG = svgEl('g', { class: 'ch01-b2' }, ctx.root);
    const s1Host = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, rootG);
    const s2Host = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, rootG);
    const s3Host = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, rootG);

    const getCueText = (cueId: string) => ctx.getCue(cueId)?.text ?? '';

    let activeTrackAnim: SliceRunHandle['trackAnim'] | null = null;
    const proxyTrackAnim: SliceRunHandle['trackAnim'] = (anim) =>
      activeTrackAnim ? activeTrackAnim(anim) : anim;

    const s1Inst: SliceInstance = s1Problem.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s1Host,
      uid: `${ctx.uid}-b2s1`,
      variant: 'b',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
    });

    const s2Inst: SliceInstance = s2SpamLab.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s2Host,
      uid: `${ctx.uid}-b2s2`,
      variant: 'a',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
    });

    const s3Inst: SliceInstance = s3WallPolanyi.mount({
      svg: ctx.svg,
      defs: ctx.defs,
      root: s3Host,
      uid: `${ctx.uid}-b2s3`,
      variant: 'a',
      t: ctx.t,
      getCueText,
      setCaption: () => {},
      trackAnim: proxyTrackAnim,
      isLivePlayer: true,
      initialBranch: 'fp',
    });

    let awaitingResolve: ((res: SpamLabResult) => void) | null = null;

    const onLabContinue = (evt: Event) => {
      const detail = (evt as CustomEvent<SpamLabResult>).detail;
      ctx.resumeIfPaused();
      if (awaitingResolve) {
        const fn = awaitingResolve;
        awaitingResolve = null;
        fn(detail ?? { correct: 3, falsePositives: 0, missedSpam: 3 });
      }
    };
    s2Host.addEventListener('ta-spam-lab-continue', onLabContinue);

    const clearPendingInteraction = () => {
      if (awaitingResolve) {
        const fn = awaitingResolve;
        awaitingResolve = null;
        fn({ correct: 3, falsePositives: 0, missedSpam: 3 });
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
          id: 'b2-s1-problem',
          title: 'Inbox Mix & Rule Instinct',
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
            const spokeProb = await run.speakCue('ch01-1.2-problem', {
              pauseAfterMs: 300,
              onMarker: {
                inbox: () => {
                  lastAnim = s1Inst.enterPhase?.('inbox');
                },
                real: () => {
                  lastAnim = s1Inst.enterPhase?.('real');
                },
                scams: () => {
                  lastAnim = s1Inst.enterPhase?.('scams');
                },
              },
            });
            if (!spokeProb || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);

            lastAnim = undefined;
            const spokeRules = await run.speakCue('ch01-1.2-rules-instinct', {
              pauseAfterMs: 300,
              onMarker: {
                ruleFree: () => {
                  lastAnim = s1Inst.enterPhase?.('ruleFree');
                },
                ruleLink: () => {
                  lastAnim = s1Inst.enterPhase?.('ruleLink');
                },
                ruleUrgent: () => {
                  lastAnim = s1Inst.enterPhase?.('ruleUrgent');
                },
              },
            });
            if (!spokeRules || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);
          },
        },
        {
          id: 'b2-s2-spam-lab',
          title: 'Try the 3 Rules',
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
            run.setInteractiveCue(true);

            let resolvedEarly: SpamLabResult | null = null;
            const interactionPromise = new Promise<SpamLabResult>((resolve) => {
              awaitingResolve = (res) => {
                resolvedEarly = res;
                resolve(res);
              };
              run.signal.addEventListener(
                'abort',
                () => {
                  if (awaitingResolve) {
                    awaitingResolve = null;
                    resolve({ correct: 3, falsePositives: 0, missedSpam: 3 });
                  }
                },
                { once: true }
              );
            });

            const spokePrompt = await run.speakCue('ch01-1.2-lab-prompt', {
              pauseAfterMs: 120,
              onMarker: {
                switches: () => {
                  s2Inst.enterPhase?.('switches');
                },
                emails: () => {
                  s2Inst.enterPhase?.('emails');
                },
                continue: () => {
                  s2Inst.enterPhase?.('continue');
                },
              },
            });
            if (!spokePrompt || !run.isCurrent()) return;

            const labResult = resolvedEarly ?? (await interactionPromise);
            if (!run.isCurrent()) return;

            run.setInteractiveCue(false);
            s2Host.setAttribute('pointer-events', 'none');
            ctx.hostBridge.reportScore({
              unitId: 'ai-foundations',
              chapterId: ctx.script.chapterId,
              partId: ctx.script.partId,
              score: labResult.correct,
              maxScore: 6,
            });
          },
        },
        {
          id: 'b2-s3-wall-polanyi',
          title: "Explicit Specification & Polanyi's Paradox",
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
            const spokeReact = await run.speakCue('ch01-1.2-react', {
              pauseAfterMs: 280,
              onMarker: {
                blockedReal: () => {
                  lastAnim = s3Inst.enterPhase?.('blockedReal');
                },
                slippedScam: () => {
                  lastAnim = s3Inst.enterPhase?.('slippedScam');
                },
              },
            });
            if (!spokeReact || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);

            lastAnim = undefined;
            const spokeSpec = await run.speakCue('ch01-1.2-explicit-spec', {
              pauseAfterMs: 380,
              onMarker: {
                explicitSpec: () => {
                  lastAnim = s3Inst.enterPhase?.('explicitSpec');
                },
                polanyi: () => {
                  lastAnim = s3Inst.enterPhase?.('polanyi');
                },
              },
            });
            if (!spokeSpec || !run.isCurrent()) return;
            await waitAnimIfActive(run, lastAnim);

            lastAnim = undefined;
            const spokeHandoff = await run.speakCue('ch01-1.2-handoff', {
              pauseAfterMs: 420,
              onMarker: {
                handoff: () => {
                  lastAnim = s3Inst.enterPhase?.('handoff');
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
        s2Host.removeEventListener('ta-spam-lab-continue', onLabContinue);
        rootG.remove();
      },
    };
  },
};
