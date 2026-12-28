import type { DevSliceDefinition, PartScript } from '../../../engine/types';
import { svgEl } from '../../../engine/svg';
import type { SliceInstance, SlicePrototype } from './types';

export interface BeatBoardConfig {
  id: string;
  beatCode: string;
  title: string;
  script: PartScript;
  slices: readonly SlicePrototype[];
}

const BOARD_STYLE_ID = 'ta-slice-board-css';

function ensureBoardStyles(): void {
  if (document.getElementById(BOARD_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = BOARD_STYLE_ID;
  style.textContent = `
    .ta-board-root {
      width: 100%;
      height: 100%;
      overflow-y: auto;
      padding: 18px 24px 36px;
      background: #FFFFFF;
      color: #111114;
      font-family: 'Instrument Sans', 'Inter', ui-sans-serif, system-ui, sans-serif;
      box-sizing: border-box;
    }
    .ta-board-inner {
      max-width: 1680px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .ta-board-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 12px;
      border-bottom: 1px solid #EAEAEF;
    }
    .ta-board-title-wrap {
      display: flex;
      align-items: baseline;
      gap: 12px;
      flex-wrap: wrap;
    }
    .ta-board-code {
      font-family: 'IBM Plex Mono', ui-monospace, monospace;
      font-size: 12px;
      font-weight: 600;
      padding: 3px 9px;
      border-radius: 999px;
      background: #F5F5F7;
      border: 1px solid #EAEAEF;
      color: #111114;
    }
    .ta-board-title {
      font-size: 20px;
      font-weight: 700;
      letter-spacing: -0.02em;
      margin: 0;
    }
    .ta-board-controls {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .ta-board-picks {
      font-family: 'IBM Plex Mono', ui-monospace, monospace;
      font-size: 12px;
      color: #71717A;
      background: #F5F5F7;
      border: 1px solid #EAEAEF;
      border-radius: 999px;
      padding: 5px 12px;
    }
    .ta-board-seg {
      display: inline-flex;
      background: #F5F5F7;
      border: 1px solid #EAEAEF;
      border-radius: 999px;
      padding: 2px;
      gap: 2px;
    }
    .ta-board-btn {
      appearance: none;
      border: 1px solid #EAEAEF;
      background: #FFFFFF;
      color: #111114;
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 600;
      padding: 6px 12px;
      border-radius: 999px;
      cursor: pointer;
      transition: background 140ms ease, border-color 140ms ease, color 140ms ease;
    }
    .ta-board-btn:hover {
      background: #F5F5F7;
      border-color: #D8D8E0;
    }
    .ta-board-btn.is-active {
      background: #111114;
      border-color: #111114;
      color: #FFFFFF;
    }
    .ta-board-seg .ta-board-btn {
      border: none;
      background: transparent;
      color: #71717A;
      padding: 4px 11px;
    }
    .ta-board-seg .ta-board-btn.is-active {
      background: #FFFFFF;
      color: #111114;
      box-shadow: 0 1px 2px rgba(17, 17, 20, 0.08);
    }
    .ta-board-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 18px;
    }
    @media (max-width: 1080px) {
      .ta-board-grid {
        grid-template-columns: 1fr;
      }
    }
    .ta-slice-card {
      border: 1px solid #EAEAEF;
      border-radius: 14px;
      background: #FFFFFF;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .ta-slice-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 14px;
      border-bottom: 1px solid #EAEAEF;
      background: #FAFAFC;
      flex-wrap: wrap;
    }
    .ta-slice-meta {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .ta-slice-num {
      font-family: 'IBM Plex Mono', ui-monospace, monospace;
      font-size: 11px;
      font-weight: 600;
      color: #0066FF;
      background: rgba(0, 102, 255, 0.08);
      padding: 2px 7px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .ta-slice-name {
      font-size: 14px;
      font-weight: 700;
      letter-spacing: -0.01em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .ta-slice-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .ta-slice-stage-wrap {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      background: #FFFFFF;
      overflow: hidden;
    }
    .ta-slice-stage-wrap svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    .ta-slice-card-foot {
      padding: 9px 14px;
      border-top: 1px solid #EAEAEF;
      display: flex;
      flex-direction: column;
      gap: 4px;
      background: #FFFFFF;
    }
    .ta-slice-variant-summary {
      font-size: 12px;
      font-weight: 600;
      color: #111114;
    }
    .ta-slice-caption {
      font-size: 12px;
      line-height: 1.4;
      color: #71717A;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .ta-focus-wrap {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .ta-focus-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .ta-focus-stage {
      width: 100%;
      max-width: 1280px;
      margin: 0 auto;
      aspect-ratio: 16 / 9;
      border: 1px solid #EAEAEF;
      border-radius: 14px;
      background: #FFFFFF;
      overflow: hidden;
    }
    .ta-focus-stage svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    .ta-focus-caption {
      max-width: 1280px;
      width: 100%;
      margin: 0 auto;
      padding: 10px 16px;
      border-radius: 12px;
      background: #F5F5F7;
      border: 1px solid #EAEAEF;
      font-size: 13.5px;
      line-height: 1.45;
      color: #111114;
      box-sizing: border-box;
    }
  `;
  document.head.appendChild(style);
}

function buildCueLookup(script: PartScript): Map<string, string> {
  const map = new Map<string, string>();
  for (const beat of script.beats) {
    for (const sl of beat.slices ?? []) {
      for (const cue of sl.cues ?? []) map.set(cue.id, cue.text);
    }
    for (const cue of beat.cues ?? []) map.set(cue.id, cue.text);
    for (const cue of beat.outroCues ?? []) map.set(cue.id, cue.text);
  }
  return map;
}

export function createBeatReviewBoard(config: BeatBoardConfig): DevSliceDefinition {
  const { id, beatCode, title, script, slices } = config;
  const cueLookup = buildCueLookup(script);

  const t = (key: string, fallback?: string): string => {
    return script.strings[key] ?? fallback ?? key;
  };
  const getCueText = (cueId: string): string => cueLookup.get(cueId) ?? '';

  return {
    id,
    title: `Beat ${beatCode} Board · ${title}`,
    mount(_container, opts) {
      ensureBoardStyles();

      const prevStageDisplay = opts.shell.stageFrameEl.style.display;
      const prevCaptionDisplay = opts.shell.captionDockEl.style.display;
      opts.shell.stageFrameEl.style.display = 'none';
      opts.shell.captionDockEl.style.display = 'none';

      const boardRoot = document.createElement('div');
      boardRoot.className = 'ta-board-root';
      opts.shell.viewportEl.appendChild(boardRoot);

      const selectedVariants = new Map<string, string>();
      for (const s of slices) {
        selectedVariants.set(s.id, s.defaultVariant || s.variants[0]?.id || 'a');
      }

      let mode: 'grid' | 'focus' = 'grid';
      let focusedSliceId = slices[0]?.id ?? '';
      let activeInstances: SliceInstance[] = [];
      let mountSeq = 0;

      const destroyActiveInstances = () => {
        for (const inst of activeInstances) {
          try {
            inst.destroy();
          } catch {
            // ignore cleanup errors on hot switches
          }
        }
        activeInstances = [];
      };

      const formatPicks = (): string => {
        return slices
          .map((s) => `S${s.order}:${(selectedVariants.get(s.id) ?? 'a').toUpperCase()}`)
          .join(' · ');
      };

      const mountSliceInto = (
        slice: SlicePrototype,
        hostEl: HTMLElement,
        variantId: string,
        onCaption: (txt: string) => void
      ): SliceInstance => {
        hostEl.innerHTML = '';
        const uid = `b-${slice.id}-${++mountSeq}`;
        const svg = svgEl(
          'svg',
          {
            viewBox: '0 0 1920 1080',
            preserveAspectRatio: 'xMidYMid meet',
          },
          hostEl
        );
        const defs = svgEl('defs', {}, svg);
        const rootG = svgEl('g', { class: `slice-${slice.id}` }, svg);

        const inst = slice.mount({
          svg,
          defs,
          root: rootG,
          uid,
          variant: variantId,
          t,
          getCueText,
          setCaption: onCaption,
        });
        inst.replay();
        return inst;
      };

      const render = () => {
        destroyActiveInstances();
        boardRoot.innerHTML = '';

        const inner = document.createElement('div');
        inner.className = 'ta-board-inner';
        boardRoot.appendChild(inner);

        // Header
        const header = document.createElement('div');
        header.className = 'ta-board-header';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'ta-board-title-wrap';
        const codeBadge = document.createElement('span');
        codeBadge.className = 'ta-board-code';
        codeBadge.textContent = `BEAT ${beatCode} · SLICE BOARD`;
        const h1 = document.createElement('h1');
        h1.className = 'ta-board-title';
        h1.textContent = title;
        titleWrap.append(codeBadge, h1);

        const controls = document.createElement('div');
        controls.className = 'ta-board-controls';

        const picksPill = document.createElement('span');
        picksPill.className = 'ta-board-picks';
        picksPill.textContent = formatPicks();

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'ta-board-btn';
        copyBtn.textContent = 'Copy Picks';
        copyBtn.addEventListener('click', () => {
          const text = `Beat ${beatCode} picks -> ${formatPicks()}`;
          void navigator.clipboard?.writeText(text);
          copyBtn.textContent = 'Copied!';
          window.setTimeout(() => {
            copyBtn.textContent = 'Copy Picks';
          }, 1200);
        });

        const replayAllBtn = document.createElement('button');
        replayAllBtn.type = 'button';
        replayAllBtn.className = 'ta-board-btn';
        replayAllBtn.textContent = mode === 'grid' ? 'Replay All' : 'Replay';
        replayAllBtn.addEventListener('click', () => {
          for (const inst of activeInstances) inst.replay();
        });

        const modeSeg = document.createElement('div');
        modeSeg.className = 'ta-board-seg';
        const gridBtn = document.createElement('button');
        gridBtn.type = 'button';
        gridBtn.className = 'ta-board-btn';
        gridBtn.classList.toggle('is-active', mode === 'grid');
        gridBtn.textContent = 'Grid (All)';
        gridBtn.addEventListener('click', () => {
          if (mode === 'grid') return;
          mode = 'grid';
          render();
        });

        const focusBtn = document.createElement('button');
        focusBtn.type = 'button';
        focusBtn.className = 'ta-board-btn';
        focusBtn.classList.toggle('is-active', mode === 'focus');
        focusBtn.textContent = 'Focus Stage';
        focusBtn.addEventListener('click', () => {
          if (mode === 'focus') return;
          mode = 'focus';
          render();
        });

        modeSeg.append(gridBtn, focusBtn);
        controls.append(picksPill, copyBtn, replayAllBtn, modeSeg);
        header.append(titleWrap, controls);
        inner.appendChild(header);

        if (mode === 'grid') {
          const grid = document.createElement('div');
          grid.className = 'ta-board-grid';
          inner.appendChild(grid);

          for (const slice of slices) {
            const card = document.createElement('section');
            card.className = 'ta-slice-card';

            const head = document.createElement('div');
            head.className = 'ta-slice-card-head';

            const meta = document.createElement('div');
            meta.className = 'ta-slice-meta';
            const num = document.createElement('span');
            num.className = 'ta-slice-num';
            num.textContent = `S${slice.order}`;
            const name = document.createElement('span');
            name.className = 'ta-slice-name';
            name.textContent = slice.title;
            meta.append(num, name);

            const actions = document.createElement('div');
            actions.className = 'ta-slice-actions';

            const varSeg = document.createElement('div');
            varSeg.className = 'ta-board-seg';

            const stageWrap = document.createElement('div');
            stageWrap.className = 'ta-slice-stage-wrap';

            const foot = document.createElement('div');
            foot.className = 'ta-slice-card-foot';
            const summaryEl = document.createElement('div');
            summaryEl.className = 'ta-slice-variant-summary';
            const captionEl = document.createElement('div');
            captionEl.className = 'ta-slice-caption';
            foot.append(summaryEl, captionEl);

            let cardInstance: SliceInstance | null = null;
            const varButtons = new Map<string, HTMLButtonElement>();

            const mountCardVariant = (vId: string) => {
              selectedVariants.set(slice.id, vId);
              picksPill.textContent = formatPicks();
              for (const [idKey, b] of varButtons) {
                b.classList.toggle('is-active', idKey === vId);
              }
              const vMeta = slice.variants.find((v) => v.id === vId);
              summaryEl.textContent = vMeta ? `${vMeta.label} — ${vMeta.summary}` : vId;

              if (cardInstance) {
                const idx = activeInstances.indexOf(cardInstance);
                if (idx >= 0) activeInstances.splice(idx, 1);
                cardInstance.destroy();
              }
              cardInstance = mountSliceInto(slice, stageWrap, vId, (txt) => {
                captionEl.textContent = txt;
              });
              activeInstances.push(cardInstance);
            };

            for (const v of slice.variants) {
              const vb = document.createElement('button');
              vb.type = 'button';
              vb.className = 'ta-board-btn';
              vb.textContent = v.id.toUpperCase();
              vb.title = `${v.label}: ${v.summary}`;
              vb.addEventListener('click', () => mountCardVariant(v.id));
              varButtons.set(v.id, vb);
              varSeg.appendChild(vb);
            }

            const replayBtn = document.createElement('button');
            replayBtn.type = 'button';
            replayBtn.className = 'ta-board-btn';
            replayBtn.textContent = '↻';
            replayBtn.title = 'Replay slice';
            replayBtn.addEventListener('click', () => cardInstance?.replay());

            const expandBtn = document.createElement('button');
            expandBtn.type = 'button';
            expandBtn.className = 'ta-board-btn';
            expandBtn.textContent = 'Focus';
            expandBtn.addEventListener('click', () => {
              focusedSliceId = slice.id;
              mode = 'focus';
              render();
            });

            actions.append(varSeg, replayBtn, expandBtn);
            head.append(meta, actions);
            card.append(head, stageWrap, foot);
            grid.appendChild(card);

            mountCardVariant(selectedVariants.get(slice.id) ?? slice.defaultVariant);
          }
          return;
        }

        // Focus Mode
        const focusSlice = slices.find((s) => s.id === focusedSliceId) ?? slices[0];
        if (!focusSlice) return;

        const focusWrap = document.createElement('div');
        focusWrap.className = 'ta-focus-wrap';
        inner.appendChild(focusWrap);

        const bar = document.createElement('div');
        bar.className = 'ta-focus-bar';

        const sliceSeg = document.createElement('div');
        sliceSeg.className = 'ta-board-seg';
        for (const s of slices) {
          const sb = document.createElement('button');
          sb.type = 'button';
          sb.className = 'ta-board-btn';
          sb.classList.toggle('is-active', s.id === focusSlice.id);
          sb.textContent = `S${s.order} · ${s.title}`;
          sb.addEventListener('click', () => {
            focusedSliceId = s.id;
            render();
          });
          sliceSeg.appendChild(sb);
        }

        const varSeg = document.createElement('div');
        varSeg.className = 'ta-board-seg';

        const stageHost = document.createElement('div');
        stageHost.className = 'ta-focus-stage';

        const captionBox = document.createElement('div');
        captionBox.className = 'ta-focus-caption';

        let focusInstance: SliceInstance | null = null;
        const varButtons = new Map<string, HTMLButtonElement>();

        const mountFocusVariant = (vId: string) => {
          selectedVariants.set(focusSlice.id, vId);
          picksPill.textContent = formatPicks();
          for (const [idKey, b] of varButtons) {
            b.classList.toggle('is-active', idKey === vId);
          }
          if (focusInstance) {
            const idx = activeInstances.indexOf(focusInstance);
            if (idx >= 0) activeInstances.splice(idx, 1);
            focusInstance.destroy();
          }
          focusInstance = mountSliceInto(focusSlice, stageHost, vId, (txt) => {
            captionBox.textContent = txt || focusSlice.subtitle;
          });
          activeInstances.push(focusInstance);
        };

        for (const v of focusSlice.variants) {
          const vb = document.createElement('button');
          vb.type = 'button';
          vb.className = 'ta-board-btn';
          vb.textContent = v.label;
          vb.title = v.summary;
          vb.addEventListener('click', () => mountFocusVariant(v.id));
          varButtons.set(v.id, vb);
          varSeg.appendChild(vb);
        }

        bar.append(sliceSeg, varSeg);
        focusWrap.append(bar, stageHost, captionBox);
        mountFocusVariant(selectedVariants.get(focusSlice.id) ?? focusSlice.defaultVariant);
      };

      render();

      return {
        replay() {
          for (const inst of activeInstances) inst.replay();
        },
        destroy() {
          destroyActiveInstances();
          boardRoot.remove();
          opts.shell.stageFrameEl.style.display = prevStageDisplay;
          opts.shell.captionDockEl.style.display = prevCaptionDisplay;
        },
      };
    },
  };
}
