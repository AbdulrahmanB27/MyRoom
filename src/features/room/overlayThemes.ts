import type { CSSProperties } from 'react'
import { DASHBOARD_TARGET } from './roomConfig'
import type { AppliedTheme } from '@/core/theme/themeStore'

type ThemeStyle = CSSProperties & Record<`--${string}`, string>

export interface OverlayTheme {
  /** Applied to the overlay panel: design-token overrides + backdrop. */
  panel: ThemeStyle
  /** Applied to the overlay header bar. */
  header: ThemeStyle
  /** Applied to the scrolling body, e.g. paper rulings or scanlines. */
  body?: ThemeStyle
}

interface OverlayThemePair {
  light: OverlayTheme
  dark: OverlayTheme
}

/** The monitor is a glowing dark screen in either theme. */
const monitor: OverlayTheme = {
  panel: {
    '--color-canvas': '#10151d',
    '--color-surface': '#1a2230',
    '--color-surface-2': '#232e40',
    '--color-line': '#2c3a52',
    '--color-line-strong': '#3d5070',
    '--color-ink': '#dce8f5',
    '--color-ink-soft': '#93a7c0',
    background: 'linear-gradient(180deg, #0d1118, #131a26)',
  },
  header: { background: '#0a0d13', '--color-ink': '#dce8f5', '--color-ink-soft': '#93a7c0', borderColor: '#1c2634' },
  body: {
    backgroundImage: 'repeating-linear-gradient(0deg, rgb(255 255 255 / 0.02) 0 1px, transparent 1px 3px)',
  },
}

/**
 * Each room object opens into a matching material: the pinboard opens
 * onto cork, the notepad onto ruled paper, the monitor onto a screen.
 * Themes work by overriding the design tokens inside the overlay, so
 * module UIs re-skin without knowing the room exists. Every material
 * has a lamplit dark twin — paper stays paper, just dimmer and warmer.
 * Room-shell only — simple and standalone keep the clean product look.
 */
const themes: Record<string, OverlayThemePair> = {
  [DASHBOARD_TARGET]: { light: monitor, dark: monitor },
  ideas: {
    light: {
      // The card box: manila folders and index cards.
      panel: {
        '--color-canvas': '#e0d0a4',
        '--color-surface': '#fbf4dd',
        '--color-surface-2': '#eee0b8',
        '--color-line': '#cdb989',
        '--color-line-strong': '#b5a071',
        '--color-ink': '#43351d',
        '--color-ink-soft': '#7d6b48',
        '--radius-panel': '0.5rem',
        '--radius-control': '0.375rem',
        background: 'linear-gradient(180deg, #decd9f, #d2bd88)',
      },
      header: { background: '#7c5f3b', '--color-ink': '#f7ecd2', '--color-ink-soft': '#dccba6', borderColor: '#5f4930' },
    },
    dark: {
      // The card box by lamplight: dark wood, aged manila.
      panel: {
        '--color-canvas': '#2e2514',
        '--color-surface': '#3c3019',
        '--color-surface-2': '#493a1f',
        '--color-line': '#584826',
        '--color-line-strong': '#6f5c33',
        '--color-ink': '#f0e3c0',
        '--color-ink-soft': '#bda878',
        '--radius-panel': '0.5rem',
        '--radius-control': '0.375rem',
        background: 'linear-gradient(180deg, #2a2112, #221a0d)',
      },
      header: { background: '#1d160b', '--color-ink': '#f0e3c0', '--color-ink-soft': '#bda878', borderColor: '#392e17' },
    },
  },
  habits: {
    light: {
      // The tracker wall: graph paper.
      panel: {
        '--color-canvas': '#f2f6ec',
        '--color-surface': '#ffffff',
        '--color-surface-2': '#e9f0e2',
        '--color-line': '#c5d6bc',
        '--color-line-strong': '#a3bd98',
        '--color-ink': '#2c3a2c',
        '--color-ink-soft': '#5f7359',
        background:
          'repeating-linear-gradient(0deg, rgb(65 132 90 / 0.10) 0 1px, transparent 1px 24px), repeating-linear-gradient(90deg, rgb(65 132 90 / 0.10) 0 1px, transparent 1px 24px), #f2f6ec',
      },
      header: { background: '#41845a', '--color-ink': '#eef6ef', '--color-ink-soft': '#cfe4d2', borderColor: '#356c49' },
    },
    dark: {
      // Graph paper after dark: green grid on deep board.
      panel: {
        '--color-canvas': '#19211a',
        '--color-surface': '#222d23',
        '--color-surface-2': '#2b392d',
        '--color-line': '#3a4c3c',
        '--color-line-strong': '#4e6650',
        '--color-ink': '#dcebdc',
        '--color-ink-soft': '#9cb59d',
        background:
          'repeating-linear-gradient(0deg, rgb(99 178 131 / 0.12) 0 1px, transparent 1px 24px), repeating-linear-gradient(90deg, rgb(99 178 131 / 0.12) 0 1px, transparent 1px 24px), #19211a',
      },
      header: { background: '#25452f', '--color-ink': '#e5f2e6', '--color-ink-soft': '#b3ccb6', borderColor: '#1c3524' },
    },
  },
  tasks: {
    light: {
      // The notepad: ruled paper with a red margin.
      panel: {
        '--color-canvas': '#fbf8ee',
        '--color-surface': '#ffffff',
        '--color-surface-2': '#f1ede0',
        '--color-line': '#d9d2bd',
        '--color-line-strong': '#c2b898',
        '--color-ink': '#31394a',
        '--color-ink-soft': '#6a7285',
        '--radius-panel': '0.375rem',
        background:
          'linear-gradient(90deg, transparent 0 40px, rgb(200 90 80 / 0.28) 40px 42px, transparent 42px), repeating-linear-gradient(180deg, #fbf8ee 0 27px, #e6edf6 27px 28px)',
      },
      header: { background: '#3d6cb4', '--color-ink': '#f2f6fb', '--color-ink-soft': '#c8d8ec', borderColor: '#31589a' },
    },
    dark: {
      // The notepad at night: slate paper, dim rulings, faded margin.
      panel: {
        '--color-canvas': '#1d2027',
        '--color-surface': '#272b34',
        '--color-surface-2': '#313745',
        '--color-line': '#3d4454',
        '--color-line-strong': '#525c72',
        '--color-ink': '#e0e5ef',
        '--color-ink-soft': '#9ba5ba',
        '--radius-panel': '0.375rem',
        background:
          'linear-gradient(90deg, transparent 0 40px, rgb(217 138 128 / 0.30) 40px 42px, transparent 42px), repeating-linear-gradient(180deg, #1d2027 0 27px, #242936 27px 28px)',
      },
      header: { background: '#243d63', '--color-ink': '#e6edf8', '--color-ink-soft': '#b3c4de', borderColor: '#1c2f4e' },
    },
  },
  goals: {
    light: {
      // The pinboard: cork and pinned paper.
      panel: {
        '--color-canvas': '#a97c50',
        '--color-surface': '#f7ecd2',
        '--color-surface-2': '#e9d9b8',
        '--color-line': '#8a6844',
        '--color-line-strong': '#6d4f30',
        '--color-ink': '#3a2b18',
        '--color-ink-soft': '#6b5334',
        '--radius-panel': '0.375rem',
        '--radius-control': '0.375rem',
        '--shadow-soft': '0 2px 5px rgb(40 24 8 / 0.35)',
        background:
          'radial-gradient(circle at 30% 30%, rgb(0 0 0 / 0.07) 0 2px, transparent 3px) 0 0 / 26px 26px, radial-gradient(circle at 70% 65%, rgb(255 255 255 / 0.05) 0 2px, transparent 3px) 13px 13px / 26px 26px, linear-gradient(180deg, #a97c50, #976c42)',
      },
      header: { background: '#5b4228', '--color-ink': '#f0e2c8', '--color-ink-soft': '#cbb794', borderColor: '#46331f' },
    },
    dark: {
      // Cork by lamplight: deep cork, paper cards dimmed but still paper.
      panel: {
        '--color-canvas': '#4a3620',
        '--color-surface': '#d9c8a6',
        '--color-surface-2': '#c6b28a',
        '--color-line': '#5e4527',
        '--color-line-strong': '#78592f',
        '--color-ink': '#33250f',
        '--color-ink-soft': '#615030',
        '--radius-panel': '0.375rem',
        '--radius-control': '0.375rem',
        '--shadow-soft': '0 2px 5px rgb(0 0 0 / 0.45)',
        background:
          'radial-gradient(circle at 30% 30%, rgb(0 0 0 / 0.12) 0 2px, transparent 3px) 0 0 / 26px 26px, radial-gradient(circle at 70% 65%, rgb(255 255 255 / 0.04) 0 2px, transparent 3px) 13px 13px / 26px 26px, linear-gradient(180deg, #52391f, #422d16)',
      },
      header: { background: '#33230f', '--color-ink': '#e8d8b8', '--color-ink-soft': '#b9a67f', borderColor: '#261a0b' },
    },
  },
  quotes: {
    light: {
      // The gallery wall: warm plaster and framed paper.
      panel: {
        '--color-canvas': '#c99a8a',
        '--color-surface': '#fbf4e4',
        '--color-surface-2': '#f0e4cc',
        '--color-line': '#a5766b',
        '--color-line-strong': '#8c5f53',
        '--color-ink': '#3f2b25',
        '--color-ink-soft': '#7b5c52',
        '--radius-panel': '0.25rem',
        '--shadow-soft': '0 3px 8px rgb(60 30 20 / 0.30)',
        background: 'linear-gradient(180deg, #c99a8a, #bd8b7a)',
      },
      header: { background: '#7e4a40', '--color-ink': '#f7e9dc', '--color-ink-soft': '#dbbfb2', borderColor: '#63392f' },
    },
    dark: {
      // The gallery after hours: deep plaster, frames catching lamplight.
      panel: {
        '--color-canvas': '#463029',
        '--color-surface': '#e3d3ba',
        '--color-surface-2': '#d2bfa0',
        '--color-line': '#5c3f35',
        '--color-line-strong': '#775145',
        '--color-ink': '#38251e',
        '--color-ink-soft': '#6b4f43',
        '--radius-panel': '0.25rem',
        '--shadow-soft': '0 3px 8px rgb(0 0 0 / 0.45)',
        background: 'linear-gradient(180deg, #4a332b, #3d2a23)',
      },
      header: { background: '#33201a', '--color-ink': '#eddccb', '--color-ink-soft': '#c3a795', borderColor: '#26160f' },
    },
  },
  calendar: {
    light: {
      // The desk calendar: heavy white card under a berry binding.
      panel: {
        '--color-canvas': '#efe6e0',
        '--color-surface': '#fffdfb',
        '--color-surface-2': '#f4ebe7',
        '--color-line': '#e0cfc8',
        '--color-line-strong': '#c9b0a7',
        '--color-ink': '#3b2a2f',
        '--color-ink-soft': '#76606a',
        '--radius-panel': '0.5rem',
        background: 'linear-gradient(180deg, #efe6e0, #e6dad3)',
      },
      header: { background: '#8e3b5e', '--color-ink': '#fbeef3', '--color-ink-soft': '#e3c3d1', borderColor: '#73304c' },
    },
    dark: {
      // The desk calendar by lamplight: the card dimmed, the binding deep.
      panel: {
        '--color-canvas': '#261a1f',
        '--color-surface': '#31232a',
        '--color-surface-2': '#3c2b33',
        '--color-line': '#4d3842',
        '--color-line-strong': '#654b57',
        '--color-ink': '#f1e2e8',
        '--color-ink-soft': '#bea3af',
        '--radius-panel': '0.5rem',
        background: 'linear-gradient(180deg, #281b21, #20151a)',
      },
      header: { background: '#4f2236', '--color-ink': '#f5e6ec', '--color-ink-soft': '#d2b2c0', borderColor: '#3c1828' },
    },
  },
}

const fallback: OverlayTheme = { panel: {}, header: {} }

export function getOverlayTheme(targetId: string, applied: AppliedTheme): OverlayTheme {
  return themes[targetId]?.[applied] ?? fallback
}
