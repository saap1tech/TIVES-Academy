import { apiUrl, audioUrl } from '../engine/api';
import { parseMarkedText, resolveCueMarkers } from '../engine/markers';
import type { BeatScript, CueScript, Locale, PartScript } from '../engine/types';
import './studio.css';

type StudioTab = 'script' | 'strings' | 'theme' | 'knowledge';

interface DevManifestChapter {
  id: string;
  order: number;
  title: string;
  parts: Array<{ id: string; code: string; title: string; locales: Locale[] }>;
  knowledgeFiles: string[];
}

interface DevManifest {
  unitId: string;
  title: string;
  defaultLocale: Locale;
  supportedLocales: Locale[];
  chapters: DevManifestChapter[];
}

interface AudioClipStatus {
  exists: boolean;
  bytes: number;
}

interface ActiveTapSession {
  cue: CueScript;
  audio: HTMLAudioElement;
  stop: () => void;
  stampCurrent: () => void;
}

function countWords(text: string): number {
  const clean = parseMarkedText(text).displayText;
  return clean.trim().split(/\s+/).filter(Boolean).length;
}

function estSeconds(text: string): number {
  const words = countWords(text);
  if (words === 0) return 0;
  return Math.max(1, Math.round((words / 155) * 60));
}

function formatMs(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  return `${(clamped / 1000).toFixed(2)}s (${clamped}ms)`;
}

function collectBeatCuesForStats(beat: BeatScript): CueScript[] {
  const fromSlices = (beat.slices || []).flatMap((sl) => sl.cues || []);
  return [...fromSlices, ...(beat.cues || []), ...(beat.outroCues || [])];
}

function buildPlayerHref(params: Record<string, string | null>): string {
  const url = new URL(window.location.href);
  url.hash = '';
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === '') url.searchParams.delete(k);
    else url.searchParams.set(k, v);
  }
  return url.toString();
}

/**
 * Lightweight Gallery Minimal Dev Studio mounted at `#studio` (dev-only).
 */
export function mountDevStudio(root: HTMLElement, onExit: () => void): () => void {
  let destroyed = false;
  let activeTab: StudioTab = 'script';
  let manifest: DevManifest | null = null;
  let selectedChapter = '';
  let selectedPart = '';
  let selectedLocale: Locale = 'en';
  let soloBeatId = '';

  let scriptData: PartScript | null = null;
  let audioStatus: Record<string, AudioClipStatus> = {};
  let themeData: Record<string, unknown> | null = null;

  let knowledgeFiles: string[] = [];
  let selectedKnowledgeFile = '';
  let knowledgeContent = '';

  let statusMsg = '';
  let statusTone: 'neutral' | 'ok' | 'error' = 'neutral';
  let busy = false;
  let audioCacheBust = Date.now();
  let activeTap: ActiveTapSession | null = null;
  const activeAudios = new Set<HTMLAudioElement>();
  let liveStatusBarEl: HTMLElement | null = null;
  let liveStatusTextEl: HTMLElement | null = null;

  // Tutor test form state
  let tutorEndpoint: 'ask' | 'react' = 'ask';
  let tutorQuestion = 'How is content organized in Tives Academy?';
  let tutorSceneState = '{"toggled": true}';
  let tutorResponseJson = '';

  const updateStatusInPlace = (msg: string, tone: 'neutral' | 'ok' | 'error' = 'neutral') => {
    statusMsg = msg;
    statusTone = tone;
    if (liveStatusBarEl && liveStatusTextEl) {
      liveStatusBarEl.hidden = !msg;
      liveStatusBarEl.className = `studio-status ${tone === 'ok' ? 'is-ok' : tone === 'error' ? 'is-error' : ''}`;
      liveStatusTextEl.textContent = msg;
      return true;
    }
    return false;
  };

  const setStatus = (msg: string, tone: 'neutral' | 'ok' | 'error' = 'neutral') => {
    statusMsg = msg;
    statusTone = tone;
    render();
  };

  const setLiveStatus = (msg: string, tone: 'neutral' | 'ok' | 'error' = 'neutral') => {
    if (!updateStatusInPlace(msg, tone)) {
      render();
    }
  };

  const stopAllStudioAudio = () => {
    activeTap?.stop();
    activeTap = null;
    for (const a of Array.from(activeAudios)) {
      try {
        a.pause();
        a.removeAttribute('src');
        a.load();
      } catch {
        // ignore
      }
      activeAudios.delete(a);
    }
  };

  const loadCueAudioUrl = async (cue: CueScript): Promise<string> => {
    const status = audioStatus[cue.id];
    if (status?.exists) {
      return `${audioUrl(cue.id, selectedLocale)}?t=${audioCacheBust}`;
    }
    const clean = parseMarkedText(cue.text).displayText;
    const res = await fetch(apiUrl('/api/tts'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: clean,
        locale: selectedLocale,
        voice: scriptData?.ttsVoice,
      }),
    });
    if (!res.ok) {
      throw new Error(
        `Audio clip not found yet for "${cue.id}" (${selectedLocale}). Click Save & Re-bake Changed first.`
      );
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  };

  const fetchJson = async <T>(path: string, init?: RequestInit): Promise<T> => {
    const res = await fetch(apiUrl(path), init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `HTTP ${res.status}`);
    }
    return data as T;
  };

  const loadScript = async () => {
    scriptData = null;
    audioStatus = {};
    if (!selectedChapter || !selectedPart) {
      render();
      return;
    }
    try {
      const res = await fetchJson<{
        script: PartScript;
        audioStatus: Record<string, AudioClipStatus>;
      }>(
        `/api/dev/script?chapter=${encodeURIComponent(selectedChapter)}&part=${encodeURIComponent(selectedPart)}&locale=${encodeURIComponent(selectedLocale)}`
      );
      if (destroyed) return;
      scriptData = res.script;
      audioStatus = res.audioStatus || {};
      soloBeatId = scriptData.beats?.[0]?.id || '';
      render();
    } catch (err) {
      if (destroyed) return;
      setStatus(
        `No script loaded for ${selectedChapter}/${selectedPart}.${selectedLocale}.json (${(err as Error).message}).`,
        'neutral'
      );
    }
  };

  const loadTheme = async () => {
    try {
      const res = await fetchJson<{ theme: Record<string, unknown> }>('/api/dev/theme');
      if (destroyed) return;
      themeData = res.theme;
      render();
    } catch (err) {
      if (!destroyed) setStatus(`Failed to load theme: ${(err as Error).message}`, 'error');
    }
  };

  const loadKnowledgeList = async (preferredFile?: string) => {
    knowledgeFiles = [];
    selectedKnowledgeFile = '';
    knowledgeContent = '';
    if (!selectedChapter) {
      render();
      return;
    }
    try {
      const res = await fetchJson<{ files: string[] }>(
        `/api/dev/knowledge?chapter=${encodeURIComponent(selectedChapter)}`
      );
      if (destroyed) return;
      knowledgeFiles = res.files || [];
      const targetFile =
        preferredFile && knowledgeFiles.includes(preferredFile)
          ? preferredFile
          : knowledgeFiles[0] || '';
      if (targetFile) {
        await loadKnowledgeFile(targetFile);
      } else {
        render();
      }
    } catch (err) {
      if (!destroyed) setStatus(`Failed to list knowledge: ${(err as Error).message}`, 'error');
    }
  };

  const loadKnowledgeFile = async (file: string) => {
    if (!selectedChapter || !file) return;
    try {
      const res = await fetchJson<{ content: string; file: string }>(
        `/api/dev/knowledge?chapter=${encodeURIComponent(selectedChapter)}&file=${encodeURIComponent(file)}`
      );
      if (destroyed) return;
      selectedKnowledgeFile = res.file;
      knowledgeContent = res.content;
      render();
    } catch (err) {
      if (!destroyed) setStatus(`Failed to load ${file}: ${(err as Error).message}`, 'error');
    }
  };

  const loadManifest = async () => {
    try {
      const data = await fetchJson<DevManifest>('/api/dev/manifest');
      if (destroyed) return;
      manifest = data;
      const withParts = data.chapters.find((c) => c.parts.length > 0) ?? data.chapters[0];
      selectedChapter = withParts?.id || '';
      selectedPart = withParts?.parts[0]?.id || '';
      selectedLocale = data.defaultLocale || 'en';
      await Promise.all([loadScript(), loadTheme(), loadKnowledgeList()]);
    } catch (err) {
      if (!destroyed) {
        setStatus(
          `Could not connect to Dev Studio server (${(err as Error).message}). Start server with: cd server && npm run dev`,
          'error'
        );
      }
    }
  };

  const saveScriptOnly = async (): Promise<boolean> => {
    if (!scriptData || !selectedChapter || !selectedPart) return false;
    busy = true;
    render();
    try {
      await fetchJson('/api/dev/script', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chapter: selectedChapter,
          part: selectedPart,
          locale: selectedLocale,
          script: scriptData,
        }),
      });
      busy = false;
      setStatus(`Saved ${selectedChapter}/parts/${selectedPart}.${selectedLocale}.json`, 'ok');
      return true;
    } catch (err) {
      busy = false;
      setStatus(`Save failed: ${(err as Error).message}`, 'error');
      return false;
    }
  };

  const saveAndRebake = async () => {
    if (!scriptData || !selectedChapter || !selectedPart) return;
    busy = true;
    setStatus('Saving script and incrementally baking changed cues...', 'neutral');
    try {
      await fetchJson('/api/dev/script', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chapter: selectedChapter,
          part: selectedPart,
          locale: selectedLocale,
          script: scriptData,
        }),
      });
      const bakeRes = await fetchJson<{
        baked: number;
        skipped: number;
        total: number;
        locale: string;
        voice: string;
      }>('/api/dev/bake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chapter: selectedChapter,
          part: selectedPart,
          locale: selectedLocale,
        }),
      });
      busy = false;
      audioCacheBust = Date.now();
      await loadScript();
      setStatus(
        `Saved & baked (${bakeRes.locale}, ${bakeRes.voice}): ${bakeRes.baked} baked, ${bakeRes.skipped} up-to-date.`,
        'ok'
      );
    } catch (err) {
      busy = false;
      setStatus(`Save/bake failed: ${(err as Error).message}`, 'error');
    }
  };

  const saveTheme = async () => {
    if (!themeData) return;
    busy = true;
    render();
    try {
      await fetchJson('/api/dev/theme', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: themeData }),
      });
      busy = false;
      setStatus('Saved design/theme.json', 'ok');
    } catch (err) {
      busy = false;
      setStatus(`Failed to save theme: ${(err as Error).message}`, 'error');
    }
  };

  const saveKnowledge = async () => {
    if (!selectedChapter || !selectedKnowledgeFile) return;
    busy = true;
    render();
    try {
      const res = await fetchJson<{ files: string[] }>('/api/dev/knowledge', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chapter: selectedChapter,
          file: selectedKnowledgeFile,
          content: knowledgeContent,
        }),
      });
      knowledgeFiles = res.files;
      busy = false;
      setStatus(`Saved content/${selectedChapter}/knowledge/${selectedKnowledgeFile}`, 'ok');
    } catch (err) {
      busy = false;
      setStatus(`Failed to save knowledge: ${(err as Error).message}`, 'error');
    }
  };

  const runTutorTest = async () => {
    busy = true;
    tutorResponseJson = 'Calling local server...';
    render();
    try {
      let parsedScene: Record<string, unknown> = {};
      try {
        parsedScene = tutorSceneState.trim() ? JSON.parse(tutorSceneState) : {};
      } catch {
        throw new Error('Scene state must be valid JSON');
      }
      const beat = scriptData?.beats?.find((b) => b.id === soloBeatId) ?? scriptData?.beats?.[0];
      const endpoint = tutorEndpoint === 'ask' ? '/api/tutor/ask' : '/api/tutor/react';
      const payload =
        tutorEndpoint === 'ask'
          ? {
              unitId: manifest?.unitId || 'ai-foundations',
              chapterId: selectedChapter,
              partId: selectedPart,
              beatId: beat?.id || '',
              beatTitle: beat?.title || '',
              locale: selectedLocale,
              question: tutorQuestion,
              sceneState: parsedScene,
              history: [],
            }
          : {
              unitId: manifest?.unitId || 'ai-foundations',
              chapterId: selectedChapter,
              partId: selectedPart,
              beatId: beat?.id || '',
              beatTitle: beat?.title || '',
              locale: selectedLocale,
              trigger: 'milestone',
              milestoneId: 'studio_test',
              milestoneSummary: tutorQuestion,
              sceneState: parsedScene,
            };

      const res = await fetchJson<Record<string, unknown>>(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      busy = false;
      tutorResponseJson = JSON.stringify(res, null, 2);
      setStatus(`Received response from ${endpoint}`, 'ok');
    } catch (err) {
      busy = false;
      tutorResponseJson = `Error: ${(err as Error).message}`;
      setStatus(`Tutor test failed: ${(err as Error).message}`, 'error');
    }
  };

  // ── Tab Renderers ──────────────────────────────────────────────────────────

  const renderScriptTab = (body: HTMLElement) => {
    if (!scriptData) {
      const empty = document.createElement('div');
      empty.className = 'studio-empty';
      empty.textContent =
        'Select a Chapter & Part with a JSON script, or create one under content/<chapter>/parts/<part>.en.json.';
      body.appendChild(empty);
      return;
    }

    const topActions = document.createElement('div');
    topActions.className = 'studio-card';
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.flexWrap = 'wrap';
    row.style.alignItems = 'center';
    row.style.justifyContent = 'space-between';
    row.style.gap = '10px';

    const totalWords = scriptData.beats.reduce(
      (sum, b) => sum + collectBeatCuesForStats(b).reduce((s, c) => s + countWords(c.text), 0),
      0
    );
    const totalSec = scriptData.beats.reduce(
      (sum, b) => sum + collectBeatCuesForStats(b).reduce((s, c) => s + estSeconds(c.text), 0),
      0
    );

    const summary = document.createElement('div');
    summary.className = 'studio-meta-mono';
    summary.textContent = `${scriptData.beats.length} beat(s) · ${totalWords} words · ~${totalSec}s narration · voice: ${scriptData.ttsVoice || 'default'} · Tip: Click Tap-to-Mark (M) on any cue to stamp [[markers]]`;

    const btnWrap = document.createElement('div');
    btnWrap.style.display = 'flex';
    btnWrap.style.gap = '8px';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'studio-btn';
    saveBtn.disabled = busy;
    saveBtn.textContent = 'Save JSON';
    saveBtn.addEventListener('click', () => void saveScriptOnly());

    const bakeBtn = document.createElement('button');
    bakeBtn.type = 'button';
    bakeBtn.className = 'studio-btn studio-btn-primary';
    bakeBtn.disabled = busy;
    bakeBtn.textContent = 'Save & Re-bake Changed';
    bakeBtn.addEventListener('click', () => void saveAndRebake());

    btnWrap.append(saveBtn, bakeBtn);
    row.append(summary, btnWrap);
    topActions.appendChild(row);
    body.appendChild(topActions);

    scriptData.beats.forEach((beat: BeatScript) => {
      const card = document.createElement('div');
      card.className = 'studio-card';

      const head = document.createElement('div');
      head.className = 'studio-card-head';

      const left = document.createElement('div');
      left.style.display = 'flex';
      left.style.alignItems = 'center';
      left.style.gap = '10px';
      left.style.flexWrap = 'wrap';

      const enableLabel = document.createElement('label');
      enableLabel.className = 'studio-field';
      const enableCb = document.createElement('input');
      enableCb.type = 'checkbox';
      enableCb.checked = beat.enabled !== false;
      enableCb.addEventListener('change', () => {
        beat.enabled = enableCb.checked;
      });
      enableLabel.append(enableCb, document.createTextNode('Enabled'));

      const codeSpan = document.createElement('span');
      codeSpan.className = 'studio-meta-mono';
      codeSpan.textContent = `${beat.code} (${beat.id})`;

      const titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.className = 'studio-input';
      titleInput.value = beat.title;
      titleInput.placeholder = 'Beat title';
      titleInput.addEventListener('input', () => {
        beat.title = titleInput.value;
      });

      const typeBadge = document.createElement('span');
      typeBadge.className = 'studio-meta-mono';
      typeBadge.textContent = `[${beat.type}]`;

      left.append(enableLabel, codeSpan, titleInput, typeBadge);

      const right = document.createElement('div');
      right.style.display = 'flex';
      right.style.gap = '6px';

      const soloLink = document.createElement('a');
      soloLink.className = 'studio-btn studio-btn-sm';
      soloLink.href = buildPlayerHref({
        chapter: selectedChapter,
        part: selectedPart,
        lang: selectedLocale,
        soloBeat: beat.id,
        embed: null,
      });
      soloLink.textContent = 'Play Solo Beat';

      const addCueBtn = document.createElement('button');
      addCueBtn.type = 'button';
      addCueBtn.className = 'studio-btn studio-btn-sm';
      addCueBtn.textContent = '+ Add Cue';
      addCueBtn.addEventListener('click', () => {
        if (!beat.cues) beat.cues = [];
        const nextIdx = beat.cues.length + 1;
        beat.cues.push({
          id: `${beat.id}-cue-${nextIdx}`,
          text: '',
          visual: '',
          pauseAfterMs: 350,
        });
        render();
      });

      right.append(soloLink, addCueBtn);
      head.append(left, right);
      card.appendChild(head);

      const renderCueRow = (cueList: CueScript[], cue: CueScript, cIdx: number): HTMLElement => {
        const cueRow = document.createElement('div');
        cueRow.className = 'studio-cue-row';

        const cueTop = document.createElement('div');
        cueTop.className = 'studio-cue-top';

        const idWrap = document.createElement('div');
        idWrap.style.display = 'flex';
        idWrap.style.alignItems = 'center';
        idWrap.style.gap = '8px';
        idWrap.style.flexWrap = 'wrap';

        const idInput = document.createElement('input');
        idInput.type = 'text';
        idInput.className = 'studio-input studio-input-mono';
        idInput.style.width = '180px';
        idInput.value = cue.id;
        idInput.title = 'Cue ID';
        idInput.addEventListener('input', () => {
          cue.id = idInput.value.trim();
        });

        const pauseLabel = document.createElement('label');
        pauseLabel.className = 'studio-field';
        pauseLabel.textContent = 'pauseMs';
        const pauseInput = document.createElement('input');
        pauseInput.type = 'number';
        pauseInput.className = 'studio-input studio-input-mono';
        pauseInput.style.width = '82px';
        pauseInput.value = String(cue.pauseAfterMs ?? 300);
        pauseInput.addEventListener('input', () => {
          const n = Number(pauseInput.value);
          cue.pauseAfterMs = Number.isFinite(n) && n >= 0 ? n : 300;
        });
        pauseLabel.appendChild(pauseInput);

        const stats = document.createElement('span');
        stats.className = 'studio-meta-mono';
        const clip = audioStatus[cue.id];
        const updateStats = () => {
          const clipLabel = clip?.exists
            ? `mp3 ${(clip.bytes / 1024).toFixed(1)}KB`
            : 'no mp3';
          stats.textContent = `${countWords(cue.text)}w · ~${estSeconds(cue.text)}s · ${clipLabel}`;
        };
        updateStats();

        idWrap.append(idInput, pauseLabel, stats);

        const controls = document.createElement('div');
        controls.style.display = 'flex';
        controls.style.gap = '5px';

        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'studio-btn studio-btn-sm';
        upBtn.textContent = '↑';
        upBtn.disabled = cIdx === 0;
        upBtn.addEventListener('click', () => {
          [cueList[cIdx - 1], cueList[cIdx]] = [cueList[cIdx], cueList[cIdx - 1]];
          render();
        });

        const downBtn = document.createElement('button');
        downBtn.type = 'button';
        downBtn.className = 'studio-btn studio-btn-sm';
        downBtn.textContent = '↓';
        downBtn.disabled = cIdx === cueList.length - 1;
        downBtn.addEventListener('click', () => {
          [cueList[cIdx + 1], cueList[cIdx]] = [cueList[cIdx], cueList[cIdx + 1]];
          render();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'studio-btn studio-btn-sm studio-btn-danger';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => {
          cueList.splice(cIdx, 1);
          render();
        });

        controls.append(upBtn, downBtn, delBtn);
        cueTop.append(idWrap, controls);

        const textArea = document.createElement('textarea');
        textArea.className = 'studio-textarea';
        textArea.rows = 2;
        textArea.placeholder = 'Spoken narration text (with optional [[marker-id]] tags)...';
        textArea.value = cue.text;

        const cleanPreview = document.createElement('div');
        cleanPreview.className = 'studio-clean-preview';

        const visualInput = document.createElement('input');
        visualInput.type = 'text';
        visualInput.className = 'studio-input';
        visualInput.style.width = '100%';
        visualInput.style.marginTop = '6px';
        visualInput.placeholder = 'Visual direction note (optional)...';
        visualInput.value = cue.visual || '';
        visualInput.addEventListener('input', () => {
          cue.visual = visualInput.value;
        });

        // ── Inline Audio Scrubber & Tap-to-Mark (M) Marker Sync Editor ─────
        const syncBox = document.createElement('div');
        syncBox.className = 'studio-sync-box';

        const syncControls = document.createElement('div');
        syncControls.className = 'studio-sync-controls';

        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'studio-btn studio-btn-sm';
        playBtn.textContent = '▶ Play';

        const tapBtn = document.createElement('button');
        tapBtn.type = 'button';
        tapBtn.className = 'studio-btn studio-btn-sm';
        tapBtn.textContent = '● Tap-to-Mark (M)';

        const stampNowBtn = document.createElement('button');
        stampNowBtn.type = 'button';
        stampNowBtn.className = 'studio-btn studio-btn-sm studio-btn-record';
        stampNowBtn.hidden = true;

        const timeReadout = document.createElement('span');
        timeReadout.className = 'studio-time-readout';
        timeReadout.textContent = '0.00s / --';

        syncControls.append(playBtn, tapBtn, stampNowBtn, timeReadout);

        const timeline = document.createElement('div');
        timeline.className = 'studio-timeline';
        timeline.title = 'Click anywhere to seek';
        const progressEl = document.createElement('div');
        progressEl.className = 'studio-timeline-progress';
        const playheadEl = document.createElement('div');
        playheadEl.className = 'studio-timeline-playhead';
        timeline.append(progressEl, playheadEl);

        const markerList = document.createElement('div');
        markerList.className = 'studio-marker-list';

        syncBox.append(syncControls, timeline, markerList);

        let cardAudio: HTMLAudioElement | null = null;
        let rafId: number | null = null;
        let durationMs = Math.max(1800, estSeconds(cue.text) * 1000);
        let recordingNextIdx = -1;

        const rowByMarkerId = new Map<string, HTMLElement>();
        const pinByMarkerId = new Map<string, HTMLElement>();

        const stopCardAudio = () => {
          if (rafId !== null) {
            window.cancelAnimationFrame(rafId);
            rafId = null;
          }
          if (cardAudio) {
            cardAudio.pause();
            activeAudios.delete(cardAudio);
          }
          if (activeTap?.cue === cue) {
            activeTap = null;
          }
          recordingNextIdx = -1;
          cueRow.classList.remove('is-recording');
          playBtn.textContent = '▶ Play';
          tapBtn.textContent = '● Tap-to-Mark (M)';
          stampNowBtn.hidden = true;
          for (const r of rowByMarkerId.values()) r.classList.remove('is-next', 'is-hit');
          for (const pin of pinByMarkerId.values()) pin.classList.remove('is-active');
        };

        const ensureAudioLoaded = async (): Promise<HTMLAudioElement> => {
          if (cardAudio && cardAudio.src) return cardAudio;
          const src = await loadCueAudioUrl(cue);
          const audio = new Audio(src);
          audio.preload = 'auto';
          cardAudio = audio;
          activeAudios.add(audio);

          await new Promise<void>((resolve, reject) => {
            if (audio.readyState >= 1) {
              resolve();
              return;
            }
            const ok = () => {
              audio.removeEventListener('error', fail);
              resolve();
            };
            const fail = () => {
              audio.removeEventListener('loadedmetadata', ok);
              reject(new Error(`Failed to load audio for ${cue.id} (${selectedLocale})`));
            };
            audio.addEventListener('loadedmetadata', ok, { once: true });
            audio.addEventListener('error', fail, { once: true });
            audio.load();
          });

          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            durationMs = Math.round(audio.duration * 1000);
          }
          renderMarkersUi();
          return audio;
        };

        const updatePlayheadUi = () => {
          if (!cardAudio) return;
          const curMs = Math.round(cardAudio.currentTime * 1000);
          const dur =
            Number.isFinite(cardAudio.duration) && cardAudio.duration > 0
              ? Math.round(cardAudio.duration * 1000)
              : durationMs;
          durationMs = dur;
          const pct = Math.max(0, Math.min(100, (curMs / Math.max(1, dur)) * 100));
          progressEl.style.width = `${pct}%`;
          playheadEl.style.left = `${pct}%`;
          timeReadout.textContent = `${(curMs / 1000).toFixed(2)}s / ${(dur / 1000).toFixed(2)}s`;

          const resolved = resolveCueMarkers(cue, dur);
          for (const m of resolved) {
            const hit = curMs >= m.timeMs && curMs - m.timeMs < 450;
            rowByMarkerId.get(m.id)?.classList.toggle('is-hit', hit);
            pinByMarkerId.get(m.id)?.classList.toggle('is-active', hit);
          }
        };

        const runPlayheadLoop = () => {
          rafId = null;
          if (!cardAudio || cardAudio.paused || cardAudio.ended) return;
          updatePlayheadUi();
          rafId = window.requestAnimationFrame(runPlayheadLoop);
        };

        const renderMarkersUi = () => {
          const parsed = parseMarkedText(cue.text);
          const hasInlineTags = parsed.markers.length > 0;
          cleanPreview.hidden = !hasInlineTags;
          if (hasInlineTags) {
            cleanPreview.textContent = `Spoken: "${parsed.displayText}"`;
          }

          const resolved = resolveCueMarkers(cue, durationMs);

          for (const pin of pinByMarkerId.values()) pin.remove();
          pinByMarkerId.clear();

          for (const m of resolved) {
            const pin = document.createElement('div');
            pin.className = 'studio-timeline-pin';
            if (m.curated) pin.classList.add('is-curated');
            const pct = Math.max(0, Math.min(100, (m.timeMs / Math.max(1, durationMs)) * 100));
            pin.style.left = `${pct}%`;
            pin.title = `[[${m.id}]] @ ${formatMs(m.timeMs)}`;
            timeline.appendChild(pin);
            pinByMarkerId.set(m.id, pin);
          }

          markerList.replaceChildren();
          rowByMarkerId.clear();

          if (resolved.length === 0) {
            const hint = document.createElement('div');
            hint.className = 'studio-hint';
            hint.textContent =
              'Add inline tags like [[highlight]] in the text above to sync visual moments with audio.';
            markerList.appendChild(hint);
            return;
          }

          const inlineOrder = parsed.markers.map((m) => m.id);
          const nextTargetId =
            recordingNextIdx >= 0 && recordingNextIdx < inlineOrder.length
              ? inlineOrder[recordingNextIdx]
              : null;

          for (const m of resolved) {
            const mRow = document.createElement('div');
            mRow.className = 'studio-marker-row';
            if (m.id === nextTargetId) mRow.classList.add('is-next');

            const nameBox = document.createElement('span');
            nameBox.className = 'studio-marker-name';
            const code = document.createElement('span');
            code.textContent = `[[${m.id}]]`;
            const tag = document.createElement('span');
            tag.className = 'studio-marker-tag';
            if (m.curated) tag.classList.add('is-curated');
            tag.textContent = m.curated ? 'curated' : 'auto';
            nameBox.append(code, tag);

            const mActions = document.createElement('div');
            mActions.className = 'studio-marker-actions';

            const previewBtn = document.createElement('button');
            previewBtn.type = 'button';
            previewBtn.className = 'studio-btn studio-btn-sm';
            previewBtn.textContent = '▶ -0.4s';
            previewBtn.title = 'Play starting 400ms before this marker';
            previewBtn.addEventListener('click', async () => {
              try {
                stopAllStudioAudio();
                const audio = await ensureAudioLoaded();
                audio.currentTime = Math.max(0, (m.timeMs - 400) / 1000);
                audio.onended = () => stopCardAudio();
                await audio.play();
                playBtn.textContent = '⏸ Pause';
                runPlayheadLoop();
              } catch (err) {
                setLiveStatus((err as Error).message, 'error');
              }
            });

            const minusBtn = document.createElement('button');
            minusBtn.type = 'button';
            minusBtn.className = 'studio-btn studio-btn-sm';
            minusBtn.textContent = '-50';
            minusBtn.addEventListener('click', () => {
              cue.markers = cue.markers || {};
              cue.markers[m.id] = Math.max(0, m.timeMs - 50);
              renderMarkersUi();
            });

            const msInput = document.createElement('input');
            msInput.type = 'number';
            msInput.min = '0';
            msInput.step = '10';
            msInput.className = 'studio-input studio-ms-input';
            msInput.value = String(m.timeMs);
            msInput.addEventListener('change', () => {
              const val = Number.parseInt(msInput.value, 10);
              if (Number.isFinite(val) && val >= 0) {
                cue.markers = cue.markers || {};
                cue.markers[m.id] = val;
                renderMarkersUi();
              }
            });

            const plusBtn = document.createElement('button');
            plusBtn.type = 'button';
            plusBtn.className = 'studio-btn studio-btn-sm';
            plusBtn.textContent = '+50';
            plusBtn.addEventListener('click', () => {
              cue.markers = cue.markers || {};
              cue.markers[m.id] = m.timeMs + 50;
              renderMarkersUi();
            });

            const resetBtn = document.createElement('button');
            resetBtn.type = 'button';
            resetBtn.className = 'studio-btn studio-btn-sm';
            resetBtn.textContent = 'Reset';
            resetBtn.title = 'Clear curated ms and fall back to proportional estimate';
            resetBtn.disabled = !m.curated;
            resetBtn.addEventListener('click', () => {
              if (cue.markers) {
                delete cue.markers[m.id];
                if (Object.keys(cue.markers).length === 0) delete cue.markers;
                renderMarkersUi();
              }
            });

            mActions.append(previewBtn, minusBtn, msInput, plusBtn, resetBtn);
            mRow.append(nameBox, mActions);
            markerList.appendChild(mRow);
            rowByMarkerId.set(m.id, mRow);
          }
        };

        textArea.addEventListener('input', () => {
          cue.text = textArea.value;
          updateStats();
          renderMarkersUi();
        });

        timeline.addEventListener('click', async (e) => {
          try {
            const audio = await ensureAudioLoaded();
            const rect = timeline.getBoundingClientRect();
            const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            audio.currentTime = frac * (durationMs / 1000);
            updatePlayheadUi();
          } catch (err) {
            setLiveStatus((err as Error).message, 'error');
          }
        });

        playBtn.addEventListener('click', async () => {
          if (cardAudio && !cardAudio.paused) {
            stopCardAudio();
            return;
          }
          try {
            stopAllStudioAudio();
            const audio = await ensureAudioLoaded();
            audio.currentTime = 0;
            audio.onended = () => stopCardAudio();
            await audio.play();
            playBtn.textContent = '⏸ Pause';
            runPlayheadLoop();
          } catch (err) {
            setLiveStatus((err as Error).message, 'error');
          }
        });

        const startTapSession = async () => {
          const parsed = parseMarkedText(cue.text);
          const markerOrder = parsed.markers.map((m) => m.id);
          if (markerOrder.length === 0) {
            setLiveStatus(`Add at least one [[marker]] tag in "${cue.id}" before tapping.`, 'error');
            return;
          }
          if (activeTap?.cue === cue) {
            stopCardAudio();
            return;
          }
          try {
            stopAllStudioAudio();
            const audio = await ensureAudioLoaded();
            audio.currentTime = 0;
            recordingNextIdx = 0;
            cueRow.classList.add('is-recording');
            tapBtn.textContent = '■ Stop Recording';
            stampNowBtn.hidden = false;
            stampNowBtn.textContent = `Stamp [[${markerOrder[0]}]] (M)`;

            const stampCurrent = () => {
              if (recordingNextIdx < 0 || recordingNextIdx >= markerOrder.length) return;
              const id = markerOrder[recordingNextIdx];
              const ms = Math.round(audio.currentTime * 1000);
              cue.markers = cue.markers || {};
              cue.markers[id] = ms;
              setLiveStatus(`Stamped [[${id}]] = ${ms}ms`, 'ok');
              recordingNextIdx += 1;
              if (recordingNextIdx >= markerOrder.length) {
                setLiveStatus(
                  `All ${markerOrder.length} markers stamped for "${cue.id}". Click Save JSON to persist.`,
                  'ok'
                );
                stampNowBtn.hidden = true;
                recordingNextIdx = -1;
                cueRow.classList.remove('is-recording');
                tapBtn.textContent = '● Tap-to-Mark (M)';
              } else {
                stampNowBtn.textContent = `Stamp [[${markerOrder[recordingNextIdx]}]] (M)`;
              }
              renderMarkersUi();
            };

            activeTap = {
              cue,
              audio,
              stop: stopCardAudio,
              stampCurrent,
            };

            audio.onended = () => stopCardAudio();
            renderMarkersUi();
            await audio.play();
            playBtn.textContent = '⏸ Pause';
            runPlayheadLoop();
            setLiveStatus(
              `Listening to "${cue.id}" — press M (or click Stamp) at each visual moment.`,
              'neutral'
            );
          } catch (err) {
            stopCardAudio();
            setLiveStatus((err as Error).message, 'error');
          }
        };

        tapBtn.addEventListener('click', () => {
          void startTapSession();
        });
        stampNowBtn.addEventListener('click', () => {
          activeTap?.stampCurrent();
        });

        renderMarkersUi();
        cueRow.append(cueTop, textArea, cleanPreview, syncBox, visualInput);
        return cueRow;
      };

      const slices = beat.slices || [];
      if (slices.length > 0) {
        for (const sl of slices) {
          const slBlock = document.createElement('div');
          slBlock.className = 'studio-slice-block';

          const slHead = document.createElement('div');
          slHead.className = 'studio-slice-head';

          const slLabel = document.createElement('span');
          slLabel.className = 'studio-slice-label';
          slLabel.textContent = `Slice · ${sl.id}${sl.title ? ` — ${sl.title}` : ''}${sl.interactive ? ' (Interactive)' : ''}`;

          const addSliceCueBtn = document.createElement('button');
          addSliceCueBtn.type = 'button';
          addSliceCueBtn.className = 'studio-btn studio-btn-sm';
          addSliceCueBtn.textContent = '+ Add Slice Cue';
          addSliceCueBtn.addEventListener('click', () => {
            if (!sl.cues) sl.cues = [];
            sl.cues.push({
              id: `${sl.id}-cue-${sl.cues.length + 1}`,
              text: '',
              visual: '',
              pauseAfterMs: 300,
            });
            render();
          });

          slHead.append(slLabel, addSliceCueBtn);
          slBlock.appendChild(slHead);

          (sl.cues || []).forEach((cue: CueScript, cIdx: number) => {
            slBlock.appendChild(renderCueRow(sl.cues, cue, cIdx));
          });
          card.appendChild(slBlock);
        }
      }

      const flatCues = beat.cues || [];
      flatCues.forEach((cue: CueScript, cIdx: number) => {
        card.appendChild(renderCueRow(flatCues, cue, cIdx));
      });

      const outroCues = beat.outroCues || [];
      if (outroCues.length > 0) {
        const outroBlock = document.createElement('div');
        outroBlock.className = 'studio-slice-block';
        const outroLabel = document.createElement('div');
        outroLabel.className = 'studio-slice-label';
        outroLabel.style.marginBottom = '8px';
        outroLabel.textContent = 'Outro Cues';
        outroBlock.appendChild(outroLabel);
        outroCues.forEach((cue: CueScript, cIdx: number) => {
          outroBlock.appendChild(renderCueRow(outroCues, cue, cIdx));
        });
        card.appendChild(outroBlock);
      }

      body.appendChild(card);
    });
  };

  const renderStringsTab = (body: HTMLElement) => {
    if (!scriptData) {
      const empty = document.createElement('div');
      empty.className = 'studio-empty';
      empty.textContent = 'Load a Part script first to edit its localized stage strings.';
      body.appendChild(empty);
      return;
    }

    const card = document.createElement('div');
    card.className = 'studio-card';

    const head = document.createElement('div');
    head.className = 'studio-card-head';
    const title = document.createElement('strong');
    title.textContent = `Stage Strings (${selectedLocale}) — accessed via ctx.t(key)`;

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '8px';

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'studio-btn';
    addBtn.textContent = '+ Add String Key';
    addBtn.addEventListener('click', () => {
      const key = window.prompt('New string key (e.g. stage.label.next):');
      if (!key || !key.trim()) return;
      if (!scriptData!.strings) scriptData!.strings = {};
      scriptData!.strings[key.trim()] = '';
      render();
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'studio-btn studio-btn-primary';
    saveBtn.disabled = busy;
    saveBtn.textContent = 'Save Strings to Part JSON';
    saveBtn.addEventListener('click', () => void saveScriptOnly());

    actions.append(addBtn, saveBtn);
    head.append(title, actions);
    card.appendChild(head);

    const entries = Object.entries(scriptData.strings || {});
    if (entries.length === 0) {
      const p = document.createElement('div');
      p.className = 'studio-meta-mono';
      p.textContent = 'No strings defined yet.';
      card.appendChild(p);
    }

    for (const [k, v] of entries) {
      const row = document.createElement('div');
      row.className = 'studio-kv-row';

      const keyEl = document.createElement('code');
      keyEl.className = 'studio-meta-mono';
      keyEl.textContent = k;

      const valInput = document.createElement('input');
      valInput.type = 'text';
      valInput.className = 'studio-input';
      valInput.value = v;
      valInput.addEventListener('input', () => {
        scriptData!.strings[k] = valInput.value;
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'studio-btn studio-btn-sm studio-btn-danger';
      delBtn.textContent = 'Remove';
      delBtn.addEventListener('click', () => {
        delete scriptData!.strings[k];
        render();
      });

      row.append(keyEl, valInput, delBtn);
      card.appendChild(row);
    }

    body.appendChild(card);
  };

  const renderThemeTab = (body: HTMLElement) => {
    if (!themeData) {
      const empty = document.createElement('div');
      empty.className = 'studio-empty';
      empty.textContent = 'Loading design/theme.json...';
      body.appendChild(empty);
      return;
    }

    const card = document.createElement('div');
    card.className = 'studio-card';

    const head = document.createElement('div');
    head.className = 'studio-card-head';
    const title = document.createElement('strong');
    title.textContent = 'Gallery Minimal Tokens (design/theme.json)';
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'studio-btn studio-btn-primary';
    saveBtn.disabled = busy;
    saveBtn.textContent = 'Save design/theme.json';
    saveBtn.addEventListener('click', () => void saveTheme());
    head.append(title, saveBtn);
    card.appendChild(head);

    const grid = document.createElement('div');
    grid.className = 'studio-grid-2';

    const colorsObj = (themeData.colors || {}) as Record<string, unknown>;
    const colorPanel = document.createElement('div');
    const colorHeading = document.createElement('h4');
    colorHeading.style.margin = '0 0 8px';
    colorHeading.textContent = 'Color Swatches';
    colorPanel.appendChild(colorHeading);

    const addColorRow = (target: Record<string, unknown>, key: string, label: string) => {
      const val = target[key];
      if (typeof val !== 'string') return;
      const row = document.createElement('div');
      row.className = 'studio-swatch-row';

      const lbl = document.createElement('span');
      lbl.className = 'studio-meta-mono';
      lbl.textContent = label;

      const ctrls = document.createElement('div');
      ctrls.className = 'studio-swatch-controls';

      const hexInput = document.createElement('input');
      hexInput.type = 'text';
      hexInput.className = 'studio-input studio-input-mono';
      hexInput.style.width = '150px';
      hexInput.value = val;

      if (/^#[0-9a-f]{6}$/i.test(val)) {
        const picker = document.createElement('input');
        picker.type = 'color';
        picker.value = val;
        picker.addEventListener('input', () => {
          target[key] = picker.value.toUpperCase();
          hexInput.value = picker.value.toUpperCase();
        });
        hexInput.addEventListener('input', () => {
          target[key] = hexInput.value;
          if (/^#[0-9a-f]{6}$/i.test(hexInput.value)) picker.value = hexInput.value;
        });
        ctrls.append(picker, hexInput);
      } else {
        hexInput.addEventListener('input', () => {
          target[key] = hexInput.value;
        });
        ctrls.append(hexInput);
      }

      row.append(lbl, ctrls);
      colorPanel.appendChild(row);
    };

    for (const [k, v] of Object.entries(colorsObj)) {
      if (typeof v === 'string') {
        addColorRow(colorsObj, k, k);
      } else if (v && typeof v === 'object') {
        for (const subKey of Object.keys(v as Record<string, unknown>)) {
          addColorRow(v as Record<string, unknown>, subKey, `series.${subKey}`);
        }
      }
    }

    const tokenPanel = document.createElement('div');
    const radiiHeading = document.createElement('h4');
    radiiHeading.style.margin = '0 0 8px';
    radiiHeading.textContent = 'Radii & Motion Tokens';
    tokenPanel.appendChild(radiiHeading);

    const addTokenGroup = (groupKey: 'radii' | 'motion') => {
      const group = (themeData?.[groupKey] || {}) as Record<string, string | number>;
      for (const [k, v] of Object.entries(group)) {
        const row = document.createElement('div');
        row.className = 'studio-swatch-row';

        const lbl = document.createElement('span');
        lbl.className = 'studio-meta-mono';
        lbl.textContent = `${groupKey}.${k}`;

        const inp = document.createElement('input');
        inp.type = typeof v === 'number' ? 'number' : 'text';
        inp.className = 'studio-input studio-input-mono';
        inp.style.width = '220px';
        inp.value = String(v);
        inp.addEventListener('input', () => {
          group[k] = typeof v === 'number' ? Number(inp.value) || 0 : inp.value;
        });

        row.append(lbl, inp);
        tokenPanel.appendChild(row);
      }
    };

    addTokenGroup('radii');
    addTokenGroup('motion');

    grid.append(colorPanel, tokenPanel);
    card.appendChild(grid);
    body.appendChild(card);
  };

  const renderKnowledgeTab = (body: HTMLElement) => {
    const grid = document.createElement('div');
    grid.className = 'studio-grid-2';

    // Left: Chapter Knowledge Editor
    const kbCard = document.createElement('div');
    kbCard.className = 'studio-card';

    const kbHead = document.createElement('div');
    kbHead.className = 'studio-card-head';

    const kbSelectWrap = document.createElement('div');
    kbSelectWrap.style.display = 'flex';
    kbSelectWrap.style.alignItems = 'center';
    kbSelectWrap.style.gap = '8px';

    const kbTitle = document.createElement('strong');
    kbTitle.textContent = `Knowledge (${selectedChapter || '—'})`;

    const fileSelect = document.createElement('select');
    fileSelect.className = 'studio-select';
    if (knowledgeFiles.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '(no files yet)';
      fileSelect.appendChild(opt);
    } else {
      for (const f of knowledgeFiles) {
        const opt = document.createElement('option');
        opt.value = f;
        opt.textContent = f;
        opt.selected = f === selectedKnowledgeFile;
        fileSelect.appendChild(opt);
      }
    }
    fileSelect.addEventListener('change', () => {
      if (fileSelect.value) void loadKnowledgeFile(fileSelect.value);
    });

    kbSelectWrap.append(kbTitle, fileSelect);

    const kbBtns = document.createElement('div');
    kbBtns.style.display = 'flex';
    kbBtns.style.gap = '6px';

    const newBtn = document.createElement('button');
    newBtn.type = 'button';
    newBtn.className = 'studio-btn studio-btn-sm';
    newBtn.textContent = '+ New .md';
    newBtn.addEventListener('click', () => {
      const raw = window.prompt('New knowledge filename (e.g. 01-concepts.md):');
      if (!raw || !raw.trim()) return;
      const name = raw.trim().endsWith('.md') ? raw.trim() : `${raw.trim()}.md`;
      selectedKnowledgeFile = name;
      if (!knowledgeFiles.includes(name)) knowledgeFiles.push(name);
      knowledgeContent = `# ${name.replace(/\.md$/i, '')}\n\n`;
      render();
    });

    const saveKbBtn = document.createElement('button');
    saveKbBtn.type = 'button';
    saveKbBtn.className = 'studio-btn studio-btn-sm studio-btn-primary';
    saveKbBtn.disabled = busy || !selectedKnowledgeFile;
    saveKbBtn.textContent = 'Save File';
    saveKbBtn.addEventListener('click', () => void saveKnowledge());

    kbBtns.append(newBtn, saveKbBtn);
    kbHead.append(kbSelectWrap, kbBtns);
    kbCard.appendChild(kbHead);

    const kbArea = document.createElement('textarea');
    kbArea.className = 'studio-textarea studio-input-mono';
    kbArea.rows = 16;
    kbArea.placeholder = 'Write chapter-scoped Markdown knowledge for AI Tutor grounding...';
    kbArea.value = knowledgeContent;
    kbArea.disabled = !selectedKnowledgeFile;
    kbArea.addEventListener('input', () => {
      knowledgeContent = kbArea.value;
    });
    kbCard.appendChild(kbArea);

    // Right: Tutor Ask / React Quick Tester
    const tutorCard = document.createElement('div');
    tutorCard.className = 'studio-card';

    const tutorHead = document.createElement('div');
    tutorHead.className = 'studio-card-head';
    const tutorTitle = document.createElement('strong');
    tutorTitle.textContent = 'Tutor API Tester';

    const epSelect = document.createElement('select');
    epSelect.className = 'studio-select';
    for (const [val, label] of [
      ['ask', 'POST /api/tutor/ask'],
      ['react', 'POST /api/tutor/react'],
    ] as const) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = label;
      opt.selected = tutorEndpoint === val;
      epSelect.appendChild(opt);
    }
    epSelect.addEventListener('change', () => {
      tutorEndpoint = epSelect.value as 'ask' | 'react';
      render();
    });
    tutorHead.append(tutorTitle, epSelect);
    tutorCard.appendChild(tutorHead);

    const qLabel = document.createElement('div');
    qLabel.className = 'studio-meta-mono';
    qLabel.style.marginBottom = '4px';
    qLabel.textContent =
      tutorEndpoint === 'ask' ? 'Learner question:' : 'Milestone summary:';

    const qArea = document.createElement('textarea');
    qArea.className = 'studio-textarea';
    qArea.rows = 3;
    qArea.value = tutorQuestion;
    qArea.addEventListener('input', () => {
      tutorQuestion = qArea.value;
    });

    const stateLabel = document.createElement('div');
    stateLabel.className = 'studio-meta-mono';
    stateLabel.style.margin = '10px 0 4px';
    stateLabel.textContent = 'sceneState (JSON):';

    const stateArea = document.createElement('textarea');
    stateArea.className = 'studio-textarea studio-input-mono';
    stateArea.rows = 3;
    stateArea.value = tutorSceneState;
    stateArea.addEventListener('input', () => {
      tutorSceneState = stateArea.value;
    });

    const fireBtn = document.createElement('button');
    fireBtn.type = 'button';
    fireBtn.className = 'studio-btn studio-btn-accent';
    fireBtn.style.marginTop = '10px';
    fireBtn.disabled = busy;
    fireBtn.textContent =
      tutorEndpoint === 'ask' ? 'Send /api/tutor/ask' : 'Send /api/tutor/react';
    fireBtn.addEventListener('click', () => void runTutorTest());

    const pre = document.createElement('pre');
    pre.className = 'studio-pre';
    pre.style.marginTop = '12px';
    pre.textContent = tutorResponseJson || '// JSON response will appear here';

    tutorCard.append(qLabel, qArea, stateLabel, stateArea, fireBtn, pre);
    grid.append(kbCard, tutorCard);
    body.appendChild(grid);
  };

  // ── Main Render ────────────────────────────────────────────────────────────

  const render = () => {
    if (destroyed) return;
    stopAllStudioAudio();
    liveStatusBarEl = null;
    liveStatusTextEl = null;
    root.innerHTML = '';

    const wrap = document.createElement('div');
    wrap.className = 'studio-root';

    // Header
    const header = document.createElement('header');
    header.className = 'studio-header';

    const hLeft = document.createElement('div');
    hLeft.className = 'studio-header-left';
    const badge = document.createElement('span');
    badge.className = 'studio-badge';
    badge.textContent = 'Tives Academy · Studio';

    const tabs = document.createElement('nav');
    tabs.className = 'studio-tabs';
    const tabDefs: Array<{ id: StudioTab; label: string }> = [
      { id: 'script', label: 'Script & Audio' },
      { id: 'strings', label: 'On-Screen Text' },
      { id: 'theme', label: 'Theme' },
      { id: 'knowledge', label: 'Knowledge & Tutor' },
    ];
    for (const td of tabDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-tab';
      btn.classList.toggle('is-active', activeTab === td.id);
      btn.textContent = td.label;
      btn.addEventListener('click', () => {
        activeTab = td.id;
        render();
      });
      tabs.appendChild(btn);
    }
    hLeft.append(badge, tabs);

    const hRight = document.createElement('div');
    hRight.className = 'studio-header-right';

    const playPartLink = document.createElement('a');
    playPartLink.className = 'studio-btn';
    playPartLink.href = buildPlayerHref({
      chapter: selectedChapter || null,
      part: selectedPart || null,
      lang: selectedLocale,
      soloBeat: null,
      embed: null,
    });
    playPartLink.textContent = 'Play Part';

    const playSoloLink = document.createElement('a');
    playSoloLink.className = 'studio-btn';
    playSoloLink.href = buildPlayerHref({
      chapter: selectedChapter || null,
      part: selectedPart || null,
      lang: selectedLocale,
      soloBeat: soloBeatId || null,
      embed: null,
    });
    playSoloLink.textContent = 'Play Solo Beat';

    const embedLink = document.createElement('a');
    embedLink.className = 'studio-btn';
    embedLink.href = buildPlayerHref({
      chapter: selectedChapter || null,
      part: selectedPart || null,
      lang: selectedLocale,
      soloBeat: null,
      embed: '1',
    });
    embedLink.textContent = 'Preview Embed (?embed=1)';

    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'studio-btn studio-btn-primary';
    exitBtn.textContent = 'Back to Player';
    exitBtn.addEventListener('click', onExit);

    hRight.append(playPartLink, playSoloLink, embedLink, exitBtn);
    header.append(hLeft, hRight);

    // Context Selector Toolbar
    const toolbar = document.createElement('div');
    toolbar.className = 'studio-toolbar';

    const selectors = document.createElement('div');
    selectors.className = 'studio-selectors';

    const chField = document.createElement('label');
    chField.className = 'studio-field';
    chField.textContent = 'Chapter';
    const chSelect = document.createElement('select');
    chSelect.className = 'studio-select';
    for (const ch of manifest?.chapters || []) {
      const opt = document.createElement('option');
      opt.value = ch.id;
      opt.textContent = `${ch.id} — ${ch.title}`;
      opt.selected = ch.id === selectedChapter;
      chSelect.appendChild(opt);
    }
    chSelect.addEventListener('change', () => {
      selectedChapter = chSelect.value;
      const chObj = manifest?.chapters.find((c) => c.id === selectedChapter);
      selectedPart = chObj?.parts[0]?.id || '';
      void Promise.all([loadScript(), loadKnowledgeList()]);
    });
    chField.appendChild(chSelect);

    const activeCh = manifest?.chapters.find((c) => c.id === selectedChapter);
    const partField = document.createElement('label');
    partField.className = 'studio-field';
    partField.textContent = 'Part';
    const partSelect = document.createElement('select');
    partSelect.className = 'studio-select';
    if (!activeCh || activeCh.parts.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '(no parts)';
      partSelect.appendChild(opt);
    } else {
      for (const p of activeCh.parts) {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = `${p.id} — ${p.title}`;
        opt.selected = p.id === selectedPart;
        partSelect.appendChild(opt);
      }
    }
    partSelect.addEventListener('change', () => {
      selectedPart = partSelect.value;
      void loadScript();
    });
    partField.appendChild(partSelect);

    const locField = document.createElement('label');
    locField.className = 'studio-field';
    locField.textContent = 'Locale';
    const locSelect = document.createElement('select');
    locSelect.className = 'studio-select';
    for (const loc of manifest?.supportedLocales || ['en', 'fr']) {
      const opt = document.createElement('option');
      opt.value = loc;
      opt.textContent = loc.toUpperCase();
      opt.selected = loc === selectedLocale;
      locSelect.appendChild(opt);
    }
    locSelect.addEventListener('change', () => {
      selectedLocale = locSelect.value as Locale;
      void loadScript();
    });
    locField.appendChild(locSelect);

    if (scriptData && scriptData.beats.length > 0) {
      const beatField = document.createElement('label');
      beatField.className = 'studio-field';
      beatField.textContent = 'Beat';
      const beatSelect = document.createElement('select');
      beatSelect.className = 'studio-select';
      for (const b of scriptData.beats) {
        const opt = document.createElement('option');
        opt.value = b.id;
        opt.textContent = `${b.code} · ${b.title}`;
        opt.selected = b.id === soloBeatId;
        beatSelect.appendChild(opt);
      }
      beatSelect.addEventListener('change', () => {
        soloBeatId = beatSelect.value;
        render();
      });
      beatField.appendChild(beatSelect);
      selectors.append(chField, partField, locField, beatField);
    } else {
      selectors.append(chField, partField, locField);
    }

    toolbar.appendChild(selectors);

    // Body
    const body = document.createElement('main');
    body.className = 'studio-body';

    const statusBar = document.createElement('div');
    statusBar.className = `studio-status ${statusTone === 'ok' ? 'is-ok' : statusTone === 'error' ? 'is-error' : ''}`;
    statusBar.hidden = !statusMsg;
    const msgSpan = document.createElement('span');
    msgSpan.textContent = statusMsg;
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.className = 'studio-btn studio-btn-sm';
    dismiss.textContent = 'Dismiss';
    dismiss.addEventListener('click', () => {
      updateStatusInPlace('', 'neutral');
    });
    statusBar.append(msgSpan, dismiss);
    body.appendChild(statusBar);
    liveStatusBarEl = statusBar;
    liveStatusTextEl = msgSpan;

    if (activeTab === 'script') renderScriptTab(body);
    else if (activeTab === 'strings') renderStringsTab(body);
    else if (activeTab === 'theme') renderThemeTab(body);
    else renderKnowledgeTab(body);

    wrap.append(header, toolbar, body);
    root.appendChild(wrap);
  };

  // Global keyboard handler for Tap-to-Mark (`M`) while recording
  const onStudioKeyDown = (e: KeyboardEvent) => {
    if (!activeTap) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
    if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      activeTap.stampCurrent();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      activeTap.stop();
    }
  };
  window.addEventListener('keydown', onStudioKeyDown);

  render();
  void loadManifest();

  return () => {
    destroyed = true;
    window.removeEventListener('keydown', onStudioKeyDown);
    stopAllStudioAudio();
    root.replaceChildren();
  };
}
