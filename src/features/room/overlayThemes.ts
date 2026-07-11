import type { CSSProperties } from 'react'
import { DASHBOARD_TARGET } from './roomConfig'

type ThemeStyle = CSSProperties & Record<`--${string}`, string>

export interface OverlayTheme {
  /** Applied to the overlay panel: design-token overrides + backdrop. */
  panel: ThemeStyle
  /** Applied to the overlay header bar. */
  header: ThemeStyle
  /** Applied to the scrolling body, e.g. paper rulings or scanlines. */
  body?: ThemeStyle
}

/**
 * Each room object opens into a matching material: the pinboard opens
 * onto cork, the notepad onto ruled paper, the monitor onto a screen.
 * Themes work by overriding the design tokens inside the overlay, so
 * module UIs re-skin without knowing the room exists. Room-shell only —
 * simple and standalone modes keep the clean product look.
 */
const themes: Record<string, OverlayTheme> = {
  [DASHBOARD_TARGET]: {
    // The monitor: a glowing dark screen.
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
  },
  ideas: {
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
  habits: {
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
  tasks: {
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
  goals: {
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
  quotes: {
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
}

const fallback: OverlayTheme = { panel: {}, header: {} }

export function getOverlayTheme(targetId: string): OverlayTheme {
  return themes[targetId] ?? fallback
}
