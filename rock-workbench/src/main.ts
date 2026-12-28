import gsap from 'gsap';
import './style.css';
import { apiUrl, emitAcademyEvent, playerLocale } from './api';
import { CHAPTERS, getSliceByHash } from './slices/registry';
import type { SliceDefinition, SliceInstance } from './slices/types';

const CHAPTER_LABELS: Record<string, { num: string; short: string }> = {
  ch1: { num: '01', short: 'The Problem' },
  ch2: { num: '02', short: 'Inside a Neural Network' },
  ch3: { num: '03', short: 'Hidden Space & Learning' },
};
const ROCK_PART_CHAPTER: Record<string, string> = {
  'rock-farm-problem': 'ch1',
  'rock-one-neuron': 'ch2',
  'rock-hidden-space': 'ch3',
};

function createReplayIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');

  const arc = document.createElementNS(ns, 'path');
  arc.setAttribute('d', 'M3 12a9 9 0 1 0 3-6.7L3 8');
  arc.setAttribute('stroke-linecap', 'round');
  arc.setAttribute('stroke-linejoin', 'round');

  const head = document.createElementNS(ns, 'path');
  head.setAttribute('d', 'M3 3v5h5');
  head.setAttribute('stroke-linecap', 'round');
  head.setAttribute('stroke-linejoin', 'round');

  svg.append(arc, head);
  return svg;
}

function mountDemoPlayer(root: HTMLElement) {
  root.innerHTML = '';
  const locale = playerLocale();
  const query = new URLSearchParams(window.location.search);
  const requestedChapter = query.get('chapter') || '';
  const requestedPart = query.get('part') || '';
  const chapterFromQuery = ROCK_PART_CHAPTER[requestedPart] || ({
    'rock-chapter-1': 'ch1', 'rock-chapter-2': 'ch2', 'rock-chapter-3': 'ch3',
    'ch1': 'ch1', 'ch2': 'ch2', 'ch3': 'ch3',
  } as Record<string, string>)[requestedChapter];
  const initialHash = window.location.hash || (chapterFromQuery ? `#${chapterFromQuery}` : '');

  // ── Top Bar
  const topbar = document.createElement('header');
  topbar.className = 'topbar';

  const left = document.createElement('div');
  left.className = 'topbar-left';

  const brand = document.createElement('button');
  brand.type = 'button';
  brand.className = 'brand-link';
  brand.title = 'TIVES Academy · Neural Networks';

  const dot = document.createElement('span');
  dot.className = 'brand-dot';

  const brandName = document.createElement('span');
  brandName.className = 'brand-name';
  brandName.textContent = 'TIVES Academy';

  brand.append(dot, brandName);

  const divider = document.createElement('span');
  divider.className = 'topbar-divider';
  divider.setAttribute('aria-hidden', 'true');

  const sliceTitleEl = document.createElement('span');
  sliceTitleEl.className = 'slice-title';

  left.append(brand, divider, sliceTitleEl);

  const center = document.createElement('div');
  center.className = 'topbar-center';

  const chapterNav = document.createElement('nav');
  chapterNav.className = 'chapter-nav';
  chapterNav.setAttribute('aria-label', 'Chapters');

  const variantPills = document.createElement('div');
  variantPills.className = 'variant-pills';
  variantPills.setAttribute('role', 'tablist');
  variantPills.setAttribute('aria-label', 'Visual variants');
  variantPills.hidden = true;

  center.append(chapterNav, variantPills);

  const right = document.createElement('div');
  right.className = 'topbar-right';

  const topbarActions = document.createElement('div');
  topbarActions.className = 'topbar-actions';

  const replayBtn = document.createElement('button');
  replayBtn.type = 'button';
  replayBtn.className = 'replay-btn';
  replayBtn.title = 'Replay chapter (Shift+R)';
  replayBtn.append(createReplayIcon(), document.createTextNode('Replay'));
  right.append(topbarActions, replayBtn);

  topbar.append(left, center, right);

  // ── 16:9 Stage Area
  const viewport = document.createElement('main');
  viewport.className = 'stage-viewport';

  const stageFrame = document.createElement('div');
  stageFrame.className = 'stage-frame';
  viewport.append(stageFrame);

  // ── Narrator Caption Bar
  const captionDock = document.createElement('footer');
  captionDock.className = 'caption-dock';

  const captionBar = document.createElement('div');
  captionBar.className = 'caption-bar';

  const captionBadge = document.createElement('span');
  captionBadge.className = 'caption-badge';
  captionBadge.textContent = 'NARRATOR';

  const captionText = document.createElement('span');
  captionText.className = 'caption-text';

  captionBar.append(captionBadge, captionText);
  captionDock.append(captionBar);

  // Persistent learner Q&A bar. Scene narration updates `currentCaption`, so
  // the request always carries the cue currently being shown on the board.
  const askDock = document.createElement('form');
  askDock.className = 'ask-dock';
  askDock.setAttribute('aria-label', 'Ask Fahim about this scene');
  const askInput = document.createElement('input');
  askInput.type = 'text';
  askInput.name = 'question';
  askInput.maxLength = 900;
  askInput.autocomplete = 'off';
  askInput.placeholder = 'Ask Fahim about this scene';
  askInput.setAttribute('aria-label', 'Question about the current scene');
  const askButton = document.createElement('button');
  askButton.type = 'submit';
  askButton.textContent = 'Ask';
  const askStatus = document.createElement('span');
  askStatus.className = 'ask-status';
  askStatus.setAttribute('role', 'status');
  askDock.append(askInput, askButton, askStatus);

  const fahim = document.createElement('aside');
  fahim.className = 'fahim-answer';
  fahim.setAttribute('aria-live', 'polite');
  fahim.hidden = true;
  const fahimPortrait = document.createElement('img');
  fahimPortrait.src = '/assets/guide.webp';
  fahimPortrait.alt = 'Fahim';
  const fahimText = document.createElement('p');
  fahim.append(fahimPortrait, fahimText);

  viewport.append(fahim);
  root.append(topbar, viewport, captionDock, askDock);

  // ── Caption update + entrance helper
  let captionTween: gsap.core.Tween | null = null;
  let currentCaption = '';
  let answerAudio: HTMLAudioElement | null = null;
  let questionHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  let askController: AbortController | null = null;
  let lastProgressCaption = '';
  const completedChapters = new Set<string>();

  const contractMeta = () => {
    if (activeSlice.id === 'ch1' || activeSlice.id.startsWith('s1')) return {
      unitId: 'neural-networks-from-farms', chapterId: 'rock-chapter-1', partId: requestedPart === 'rock-farm-problem' ? requestedPart : 'rock-farm-problem', beatId: 's2', totalBeats: 3,
    };
    if (activeSlice.id === 'ch2' || activeSlice.id.startsWith('s2')) return {
      unitId: 'neural-networks-from-farms', chapterId: 'rock-chapter-2', partId: requestedPart === 'rock-one-neuron' ? requestedPart : 'rock-one-neuron', beatId: 's5', totalBeats: 4,
    };
    if (activeSlice.id === 'ch3' || activeSlice.id.startsWith('s3')) return {
      unitId: 'neural-networks-from-farms', chapterId: 'rock-chapter-3', partId: requestedPart === 'rock-hidden-space' ? requestedPart : 'rock-hidden-space', beatId: 's1', totalBeats: 5,
    };
    return { unitId: 'neural-networks-from-farms', chapterId: 'rock-chapter-1', partId: activeSlice.id, beatId: activeSlice.code, totalBeats: 3 };
  };

  const emitProgress = (beatIndex: number) => {
    const meta = contractMeta();
    emitAcademyEvent('progress', {
      unitId: meta.unitId, chapterId: meta.chapterId, partId: meta.partId, beatId: meta.beatId,
      beatIndex, totalBeats: meta.totalBeats, progress: beatIndex / meta.totalBeats,
    });
  };

  const savePlayerState = (caption: string) => {
    const meta = contractMeta();
    emitAcademyEvent('saveState', {
      key: `rock:${meta.chapterId}`,
      value: { unitId: meta.unitId, chapterId: meta.chapterId, partId: meta.partId,
        beatId: meta.beatId, sceneId: activeSlice.id, caption: caption.slice(0, 500) },
    });
  };

  const completeCurrentChapter = () => {
    const meta = contractMeta();
    if (completedChapters.has(meta.chapterId)) return;
    completedChapters.add(meta.chapterId);
    emitProgress(meta.totalBeats);
    emitAcademyEvent('complete', { unitId: meta.unitId, chapterId: meta.chapterId, partId: meta.partId });
  };

  const setCaption = (text: string, forceAnimate = false) => {
    const trimmed = text.trim();
    if (trimmed === currentCaption && !forceAnimate) return;
    const wasEmpty = currentCaption === '';
    currentCaption = trimmed;
    if (trimmed && trimmed !== lastProgressCaption) {
      lastProgressCaption = trimmed;
      savePlayerState(trimmed);
      if (/chapter\s+\d+\s+complete/i.test(trimmed)) completeCurrentChapter();
    }
    // Chapter 2 already has an authored Q&A checkpoint composer; keep its
    // specialist panel as the single input while that checkpoint is active.
    askDock.hidden = activeSlice.id === 'ch2' && !trimmed;
    captionTween?.kill();

    if (!trimmed) {
      captionBar.setAttribute('aria-hidden', 'true');
      captionTween = gsap.to(captionBar, {
        opacity: 0,
        y: 4,
        duration: 0.24,
        ease: 'power2.out',
      });
      return;
    }

    captionBar.removeAttribute('aria-hidden');
    captionText.textContent = trimmed;
    captionTween = gsap.fromTo(
      captionBar,
      { opacity: wasEmpty ? 0 : 0.45, y: 6 },
      { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }
    );
  };

  const sceneMeta = () => {
    if (activeSlice.id === 'ch1' || activeSlice.id.startsWith('s1')) return { lessonId: 'rock-farm-problem', beatId: 'beat-1.2' };
    if (activeSlice.id === 'ch2' || activeSlice.id.startsWith('s2')) return { lessonId: 'rock-one-neuron', beatId: 'beat-2.4' };
    if (activeSlice.id === 'ch3' || activeSlice.id.startsWith('s3')) return { lessonId: 'rock-hidden-space', beatId: 'beat-3.1' };
    return { lessonId: activeSlice.id, beatId: activeSlice.code };
  };

  askDock.addEventListener('submit', async (event) => {
    event.preventDefault();
    const question = askInput.value.trim();
    if (!question || askButton.disabled) return;
    askController?.abort();
    const controller = new AbortController();
    askController = controller;
    askButton.disabled = true;
    askStatus.textContent = 'Fahim is thinking…';
    const { lessonId } = sceneMeta();
    const cue = currentCaption || activeSlice.narration;
    try {
      const meta = contractMeta();
      const response = await fetch(apiUrl('/api/tutor/ask'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          ...meta, locale, courseId: meta.unitId, lessonId,
          beatTitle: activeSlice.title, beatContext: cue, question,
          history: questionHistory.slice(-6), recentTranscript: [cue],
          sceneState: { chapter: activeSlice.id, scene: activeSlice.title, hash: location.hash },
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
      const reply = String(result.replyText || result.spokenText || '').trim();
      const spoken = String(result.spokenText || reply).trim();
      if (!reply) throw new Error('Fahim could not form an answer. Please try again.');
      questionHistory = [...questionHistory, { role: 'user' as const, content: question }, { role: 'assistant' as const, content: reply }].slice(-6);
      fahimText.textContent = reply;
      fahim.hidden = false;
      gsap.fromTo(fahim, { autoAlpha: 0, x: 36, y: 8 }, { autoAlpha: 1, x: 0, y: 0, duration: 0.45, ease: 'power3.out' });
      answerAudio?.pause();
      const tts = await fetch(apiUrl('/api/tts'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: spoken, locale: result.locale || locale, voice: 'narrator' }) });
      if (tts.ok) {
        const url = URL.createObjectURL(await tts.blob());
        answerAudio = new Audio(url);
        answerAudio.onended = () => URL.revokeObjectURL(url);
        try { await answerAudio.play(); askStatus.textContent = ''; }
        catch { URL.revokeObjectURL(url); askStatus.textContent = 'Answer ready; tap Ask to enable narrator playback.'; }
      } else askStatus.textContent = 'Answer ready; workstation narrator is unavailable.';
      askInput.value = '';
    } catch (error) {
      if (!controller.signal.aborted) askStatus.textContent = error instanceof Error ? error.message : 'Could not reach Fahim.';
    } finally {
      if (askController === controller) askController = null;
      askButton.disabled = false;
    }
  });

  // ── Active Chapter / Archived Slice State
  let activeSlice: SliceDefinition = getSliceByHash(initialHash);
  let activeVariant = activeSlice.defaultVariant;
  let activeInstance: SliceInstance | null = null;

  const chapterButtons = new Map<string, HTMLButtonElement>();
  const variantButtons = new Map<string, HTMLButtonElement>();

  const isMainChapter = (slice: SliceDefinition) =>
    CHAPTERS.some((ch) => ch.id === slice.id);

  const updateChapterButtons = () => {
    for (const [id, btn] of chapterButtons) {
      const isActive = id === activeSlice.id;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-current', isActive ? 'step' : 'false');
    }
  };

  const updateVariantButtons = () => {
    for (const [id, btn] of variantButtons) {
      const isActive = id === activeVariant;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    }
  };

  const loadSlice = (
    slice: SliceDefinition,
    opts: { updateHash?: boolean; autoStart?: boolean } = {}
  ) => {
    const { updateHash = true, autoStart = false } = opts;
    activeInstance?.destroy();
    askController?.abort();
    answerAudio?.pause();
    fahim.hidden = true;
    questionHistory = [];
    root.classList.remove('is-prestart');
    topbarActions.replaceChildren();
    captionBadge.textContent = 'NARRATOR';
    activeSlice = slice;
    activeVariant = slice.defaultVariant;

    const mainChapter = isMainChapter(slice);
    replayBtn.title = mainChapter ? 'Replay chapter (Shift+R)' : 'Replay (Shift+R)';
    const targetHash = mainChapter ? `#${slice.id}` : `#${slice.code}`;
    if (updateHash && window.location.hash !== targetHash) {
      history.replaceState(null, '', targetHash);
    }

    divider.hidden = mainChapter;
    sliceTitleEl.hidden = mainChapter;
    sliceTitleEl.textContent = mainChapter
      ? ''
      : `${slice.code} · ${slice.title}`;

    chapterNav.hidden = !mainChapter;
    variantPills.hidden = mainChapter || slice.variants.length <= 1;
    updateChapterButtons();

    // Rebuild variant pills only for archived multi-variant slices
    variantButtons.clear();
    variantPills.replaceChildren();
    if (!mainChapter && slice.variants.length > 1) {
      for (const variant of slice.variants) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pill-btn';
        btn.setAttribute('role', 'tab');
        btn.textContent = variant.label;
        btn.addEventListener('click', () => {
          if (variant.id === activeVariant) {
            setCaption(activeSlice.narration, true);
            activeInstance?.replay();
            return;
          }
          activeVariant = variant.id;
          updateVariantButtons();
          setCaption(activeSlice.narration, true);
          activeInstance?.setVariant(activeVariant);
        });
        variantButtons.set(variant.id, btn);
        variantPills.append(btn);
      }
      updateVariantButtons();
    }

    // Wire end-of-chapter handoff to the next chapter in sequence
    const chapterIndex = CHAPTERS.findIndex((ch) => ch.id === slice.id);
    const nextChapter =
      chapterIndex >= 0 && chapterIndex < CHAPTERS.length - 1
        ? CHAPTERS[chapterIndex + 1]
        : null;

    currentCaption = '';
    lastProgressCaption = '';
    emitProgress(completedChapters.has(contractMeta().chapterId) ? contractMeta().totalBeats : 0);
    setCaption(slice.narration, true);
    activeInstance = slice.mount(stageFrame, {
      variantId: activeVariant,
      setCaption: (text) => setCaption(text),
      autoStart,
      onNextChapter: nextChapter
        ? () => {
            completeCurrentChapter();
            loadSlice(nextChapter, { updateHash: true, autoStart: true });
          }
        : undefined,
      shell: {
        viewportEl: viewport,
        stageFrameEl: stageFrame,
        captionDockEl: captionDock,
        captionBarEl: captionBar,
        captionBadgeEl: captionBadge,
        topbarActionsEl: topbarActions,
      },
    });
  };

  // Build 3-chapter navigation pills
  for (const chapter of CHAPTERS) {
    const meta = CHAPTER_LABELS[chapter.id] ?? {
      num: chapter.code,
      short: chapter.title,
    };
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chapter-tab';
    btn.title = chapter.title;

    const numSpan = document.createElement('span');
    numSpan.className = 'chapter-tab-num';
    numSpan.textContent = meta.num;

    const labelSpan = document.createElement('span');
    labelSpan.className = 'chapter-tab-label';
    labelSpan.textContent = meta.short;

    btn.append(numSpan, labelSpan);
    btn.addEventListener('click', (event) => {
      if (event.detail > 0) btn.blur();
      if (chapter.id === activeSlice.id) {
        setCaption(activeSlice.narration, true);
        activeInstance?.replay();
        return;
      }
      loadSlice(chapter, { updateHash: true, autoStart: false });
    });
    chapterButtons.set(chapter.id, btn);
    chapterNav.append(btn);
  }

  brand.addEventListener('click', (event) => {
    if (event.detail > 0) brand.blur();
    if (activeSlice.id !== CHAPTERS[0].id) {
      loadSlice(CHAPTERS[0], { updateHash: true, autoStart: false });
    }
  });

  replayBtn.addEventListener('click', (event) => {
    if (event.detail > 0) replayBtn.blur();
    setCaption(activeSlice.narration, true);
    activeInstance?.replay();
  });

  window.addEventListener('hashchange', () => {
    const fromHash = getSliceByHash(window.location.hash);
    if (fromHash.id !== activeSlice.id) {
      loadSlice(fromHash, { updateHash: false, autoStart: false });
    }
  });

  // Keyboard shortcuts: Shift+R replays (guarded against accidental bare R);
  // 1/2/3 switch chapters (or variants on archived slices)
  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'r' && event.shiftKey) {
      if (root.classList.contains('is-prestart')) return;
      event.preventDefault();
      setCaption(activeSlice.narration, true);
      activeInstance?.replay();
      return;
    }
    if (event.shiftKey) return;
    const idx = Number(key) - 1;
    if (isMainChapter(activeSlice)) {
      if (idx >= 0 && idx < CHAPTERS.length) {
        const next = CHAPTERS[idx];
        if (next.id !== activeSlice.id) {
          loadSlice(next, { updateHash: true, autoStart: false });
        }
      }
      return;
    }
    if (idx >= 0 && idx < activeSlice.variants.length) {
      const targetVariant = activeSlice.variants[idx];
      activeVariant = targetVariant.id;
      updateVariantButtons();
      setCaption(activeSlice.narration, true);
      activeInstance?.setVariant(activeVariant);
    }
  });

  loadSlice(activeSlice, { updateHash: false, autoStart: false });
  void fetch(apiUrl('/api/health'), { headers: { Accept: 'application/json' } }).catch(() => null);
}

const appRoot = document.getElementById('app');
if (appRoot) {
  mountDemoPlayer(appRoot);
}
