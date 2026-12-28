import gsap from 'gsap';
import { createSvgPillButton, svgEl, svgText } from '../../engine/svg';
import { THEME } from '../../engine/theme';
import type { BeatDefinition, SliceRunHandle } from '../../engine/types';

const { colors, fonts } = THEME;

async function waitIfActive(run: SliceRunHandle, tl: gsap.core.Timeline | null): Promise<void> {
  if (tl && tl.isActive() && tl.progress() < 0.999) {
    await run.waitTimeline(tl);
  }
}

/**
 * Starter Beat 2 (Interactive):
 * Reference interactive Beat using granular `slices[]`, deterministic `snap()`,
 * inline `[[markerId]]` sync, Aurora Rim waiting cue, and safe out-of-order scrubbing.
 */
export const b2Interactive: BeatDefinition = {
  id: 'b2-interactive',
  code: '0.2',
  title: 'Interactive Cue',
  type: 'interactive',
  mount(ctx) {
    const g = svgEl('g', { class: 'tpl-b2' }, ctx.root);

    const titleEl = svgText(
      ctx.t('stage.interactive.title', 'Try the interactive cue'),
      {
        x: 960,
        y: 280,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.display,
        'font-size': 48,
        'font-weight': 700,
        'letter-spacing': '-0.025em',
      },
      g
    );

    const hintEl = svgText(
      ctx.t('stage.interactive.hint', 'Toggle the switch below to complete this starter beat.'),
      {
        x: 960,
        y: 334,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 22,
        'font-weight': 500,
      },
      g
    );

    // Interactive SVG Toggle Switch (static wrapper for position, inner group for GSAP)
    const toggleW = 148;
    const toggleH = 74;
    const toggleX = 960 - toggleW / 2;
    const toggleY = 445;

    const toggleWrap = svgEl('g', { transform: `translate(${toggleX}, ${toggleY})` }, g);
    const toggleGroup = svgEl(
      'g',
      {
        class: 'tpl-toggle',
        cursor: 'pointer',
        role: 'switch',
        tabindex: '0',
        'aria-checked': 'false',
        'data-target': 'starter-toggle',
      },
      toggleWrap
    );

    const trackRect = svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: toggleW,
        height: toggleH,
        rx: toggleH / 2,
        fill: colors.surface,
        stroke: colors.borderStrong,
        'stroke-width': 2.2,
      },
      toggleGroup
    );

    const knob = svgEl(
      'circle',
      {
        cx: toggleH / 2,
        cy: toggleH / 2,
        r: 28,
        fill: '#FFFFFF',
        stroke: colors.borderStrong,
        'stroke-width': 2,
      },
      toggleGroup
    );

    const statusText = svgText(
      ctx.t('stage.toggle.off', 'Switch is off'),
      {
        x: 960,
        y: 572,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 20,
        'font-weight': 600,
      },
      g
    );

    let toggled = false;
    let completed = false;
    let awaitingResolve: (() => void) | null = null;

    const syncToggleVisual = (immediate = false) => {
      const targetCx = toggled ? toggleW - toggleH / 2 : toggleH / 2;
      const trackFill = toggled ? colors.teal : colors.surface;
      const trackStroke = toggled ? colors.teal : colors.borderStrong;
      const knobStroke = toggled ? colors.teal : colors.borderStrong;

      toggleGroup.setAttribute('aria-checked', String(toggled));
      statusText.textContent = toggled
        ? ctx.t('stage.toggle.on', 'Switch is active')
        : ctx.t('stage.toggle.off', 'Switch is off');
      statusText.setAttribute('fill', toggled ? colors.teal : colors.textMuted);

      if (immediate) {
        knob.setAttribute('cx', String(targetCx));
        trackRect.setAttribute('fill', trackFill);
        trackRect.setAttribute('stroke', trackStroke);
        knob.setAttribute('stroke', knobStroke);
      } else {
        gsap.to(knob, { attr: { cx: targetCx }, duration: 0.28, ease: 'back.out(1.4)' });
        gsap.to(trackRect, {
          attr: { fill: trackFill, stroke: trackStroke },
          duration: 0.22,
          ease: 'power2.out',
        });
        knob.setAttribute('stroke', knobStroke);
      }

      completeBtn.setDisabled(!toggled || completed);
      completeBtn.setTone(completed ? 'success' : toggled ? 'primary' : 'outline');
      completeBtn.setLabel(
        completed
          ? ctx.t('stage.cta.done', 'Completed')
          : ctx.t('stage.cta.complete', 'Complete Starter')
      );
    };

    const completeBtn = createSvgPillButton(g, {
      x: 960 - 135,
      y: 645,
      width: 270,
      height: 58,
      label: ctx.t('stage.cta.complete', 'Complete Starter'),
      tone: 'outline',
      fontSize: 19,
      onClick: () => {
        if (!toggled || completed) return;
        ctx.resumeIfPaused();
        completed = true;
        syncToggleVisual(false);
        ctx.hostBridge.reportComplete({
          unitId: 'ai-foundations',
          chapterId: ctx.script.chapterId,
          partId: ctx.script.partId,
          score: 1,
        });
        if (awaitingResolve) {
          const resolve = awaitingResolve;
          awaitingResolve = null;
          resolve();
        }
      },
    });
    completeBtn.group.setAttribute('data-target', 'complete-btn');

    const handleToggle = () => {
      if (completed) return;
      ctx.resumeIfPaused();
      toggled = !toggled;
      syncToggleVisual(false);
    };

    const onToggleKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        handleToggle();
      }
    };

    toggleGroup.addEventListener('click', handleToggle);
    toggleGroup.addEventListener('keydown', onToggleKey);

    const killAll = () => {
      gsap.killTweensOf([titleEl, hintEl, toggleGroup, statusText, completeBtn.group, knob, trackRect]);
    };

    const clearPending = () => {
      if (awaitingResolve) {
        const fn = awaitingResolve;
        awaitingResolve = null;
        fn();
      }
    };

    const reset = () => {
      killAll();
      clearPending();
      toggled = false;
      completed = false;
      syncToggleVisual(true);
      gsap.set([titleEl, hintEl, toggleGroup, statusText, completeBtn.group], {
        opacity: 0,
        y: 16,
      });
    };

    reset();

    return {
      slices: [
        {
          id: 'tpl-s3-prompt',
          title: 'Interactive Toggle',
          interactive: true,
          snap() {
            killAll();
            clearPending();
            toggled = false;
            completed = false;
            syncToggleVisual(true);
            gsap.set([titleEl, hintEl, toggleGroup, statusText, completeBtn.group], {
              opacity: 1,
              y: 0,
            });
          },
          async play(run) {
            run.setInteractiveCue(true);
            let lastTl: gsap.core.Timeline | null = null;
            const spokenPrompt = await run.speakCue('tpl-0.2-prompt', {
              pauseAfterMs: 120,
              onMarker: {
                aurora: () => {
                  const tl = gsap.timeline();
                  tl.fromTo([titleEl, hintEl], { opacity: 0.4, y: 10 }, { opacity: 1, y: 0, duration: 0.42, stagger: 0.08, ease: 'power3.out' }, 0);
                  lastTl = run.trackAnim(tl);
                },
                toggle: () => {
                  const tl = gsap.timeline();
                  tl.fromTo(
                    [toggleGroup, statusText],
                    { opacity: 0.55, y: 8 },
                    { opacity: 1, y: 0, duration: 0.42, ease: 'back.out(1.25)' },
                    0
                  );
                  lastTl = run.trackAnim(tl);
                },
                complete: () => {
                  const tl = gsap.timeline();
                  tl.fromTo(completeBtn.group, { opacity: 0.55, y: 8 }, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' }, 0);
                  lastTl = run.trackAnim(tl);
                },
              },
            });
            if (!spokenPrompt || !run.isCurrent()) return;
            await waitIfActive(run, lastTl);

            if (!completed) {
              await new Promise<void>((resolve) => {
                awaitingResolve = resolve;
                run.signal.addEventListener(
                  'abort',
                  () => {
                    if (awaitingResolve === resolve) awaitingResolve = null;
                    resolve();
                  },
                  { once: true }
                );
              });
            }
            if (!run.isCurrent()) return;
            run.setInteractiveCue(false);
          },
        },
        {
          id: 'tpl-s4-done',
          title: 'Completion State',
          snap() {
            killAll();
            clearPending();
            toggled = true;
            completed = true;
            syncToggleVisual(true);
            gsap.set([titleEl, hintEl, toggleGroup, statusText, completeBtn.group], {
              opacity: 1,
              y: 0,
            });
          },
          async play(run) {
            let lastTl: gsap.core.Timeline | null = null;
            const spoke = await run.speakCue('tpl-0.2-done', {
              pauseAfterMs: 300,
              onMarker: {
                done: () => {
                  const tl = gsap.timeline();
                  tl.fromTo(completeBtn.group, { opacity: 0.6 }, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0);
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
        reset();
        toggleGroup.removeEventListener('click', handleToggle);
        toggleGroup.removeEventListener('keydown', onToggleKey);
        g.remove();
      },
    };
  },
};
