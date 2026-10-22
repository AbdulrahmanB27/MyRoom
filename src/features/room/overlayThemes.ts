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
  /**
   * Paper pinned on a dark board (cork, plaster): the panel's ink is light,
   * for the board; this is the dark ink of the paper on it — cards, fields,
   * anything drawn on the surface colour. Read by the `data-paper` rule in
   * src/styles/index.css (the room section).
   */
  paper?: ThemeStyle
}

interface OverlayThemePair {
  light: OverlayTheme
  dark: OverlayTheme
}

/**
 * The header bar's tokens. Its controls (Full screen, Close) hover onto a
 * light tint of the bar, their tooltips are drawn in the bar's own colours
 * (an ink pill with header-coloured text) and their focus ring in its ink,
 * so a header carries a well, a canvas and a focus of its own — never the
 * panel's, which belong to the paper below it.
 */
function header(background: string, ink: string, inkSoft: string, borderColor: string): ThemeStyle {
  return {
    background,
    borderColor,
    '--color-ink': ink,
    '--color-ink-soft': inkSoft,
    '--color-ink-faint': inkSoft,
    '--color-canvas': background,
    '--color-surface-2': 'rgb(255 255 255 / 0.14)',
    '--color-focus': ink,
  }
}

/** The paper tokens a dark board's cards take back (see `paper` above). */
function paper(tokens: {
  ink: string
  inkSoft: string
  well: string
  line: string
  lineStrong: string
  surface: string
  focus: string
}): ThemeStyle {
  return {
    '--paper-ink': tokens.ink,
    '--paper-ink-soft': tokens.inkSoft,
    '--paper-well': tokens.well,
    '--paper-line': tokens.line,
    '--paper-line-strong': tokens.lineStrong,
    '--paper-canvas': tokens.surface,
    '--paper-focus': tokens.focus,
  }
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
    '--color-ink-faint': '#93a7c0',
    '--color-focus': '#e0b257',
    background: 'linear-gradient(180deg, #0d1118, #131a26)',
  },
  header: header('#0a0d13', '#dce8f5', '#93a7c0', '#1c2634'),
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
 * Each sets all three ink tiers (the faint one as its soft: a material's
 * own colours leave no room for a third) and a focus ring that reads on it.
 * Room-shell only — simple and standalone keep the clean product look, and
 * clear mode opens every overlay on glass instead (RoomOverlay).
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
        '--color-ink-soft': '#5c4a2c',
        '--color-ink-faint': '#5c4a2c',
        '--color-focus': '#7a4f06',
        '--radius-panel': '0.5rem',
        '--radius-control': '0.375rem',
        background: 'linear-gradient(180deg, #decd9f, #d2bd88)',
      },
      header: header('#7c5f3b', '#f7ecd2', '#dccba6', '#5f4930'),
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
        '--color-ink-faint': '#bda878',
        '--radius-panel': '0.5rem',
        '--radius-control': '0.375rem',
        background: 'linear-gradient(180deg, #2a2112, #221a0d)',
      },
      header: header('#1d160b', '#f0e3c0', '#bda878', '#392e17'),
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
        '--color-ink-faint': '#5f7359',
        background:
          'repeating-linear-gradient(0deg, rgb(65 132 90 / 0.10) 0 1px, transparent 1px 24px), repeating-linear-gradient(90deg, rgb(65 132 90 / 0.10) 0 1px, transparent 1px 24px), #f2f6ec',
      },
      header: header('#3a7a51', '#eef6ef', '#cfe4d2', '#2f6644'),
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
        '--color-ink-faint': '#9cb59d',
        background:
          'repeating-linear-gradient(0deg, rgb(99 178 131 / 0.12) 0 1px, transparent 1px 24px), repeating-linear-gradient(90deg, rgb(99 178 131 / 0.12) 0 1px, transparent 1px 24px), #19211a',
      },
      header: header('#25452f', '#e5f2e6', '#b3ccb6', '#1c3524'),
    },
  },
  tasks: {
    light: {
      // The notepad: ruled paper, its red margin in the gutter left of the writing.
      panel: {
        '--color-canvas': '#fbf8ee',
        '--color-surface': '#ffffff',
        '--color-surface-2': '#f1ede0',
        '--color-line': '#d9d2bd',
        '--color-line-strong': '#c2b898',
        '--color-ink': '#31394a',
        '--color-ink-soft': '#6a7285',
        '--color-ink-faint': '#6a7285',
        '--radius-panel': '0.375rem',
        background:
          'linear-gradient(90deg, transparent 0 11px, rgb(200 90 80 / 0.28) 11px 13px, transparent 13px), repeating-linear-gradient(180deg, #fbf8ee 0 27px, #e6edf6 27px 28px)',
      },
      header: header('#3d6cb4', '#f2f6fb', '#c8d8ec', '#31589a'),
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
        '--color-ink-faint': '#9ba5ba',
        '--radius-panel': '0.375rem',
        background:
          'linear-gradient(90deg, transparent 0 11px, rgb(217 138 128 / 0.30) 11px 13px, transparent 13px), repeating-linear-gradient(180deg, #1d2027 0 27px, #242936 27px 28px)',
      },
      header: header('#243d63', '#e6edf8', '#b3c4de', '#1c2f4e'),
    },
  },
  goals: {
    light: {
      // The pinboard: cork, dark enough to carry light ink, and pinned paper.
      panel: {
        '--color-canvas': '#7b5532',
        '--color-surface': '#f7ecd2',
        // A well pressed into the cork: hovers and quiet buttons on the board.
        '--color-surface-2': 'rgb(0 0 0 / 0.14)',
        '--color-line': '#5e4124',
        '--color-line-strong': '#4e3418',
        '--color-ink': '#f8eedb',
        '--color-ink-soft': '#ecdbb9',
        '--color-ink-faint': '#ecdbb9',
        '--color-focus': '#ffe0a0',
        '--radius-panel': '0.375rem',
        '--radius-control': '0.375rem',
        '--shadow-soft': '0 2px 5px rgb(40 24 8 / 0.35)',
        background:
          'radial-gradient(circle at 30% 30%, rgb(0 0 0 / 0.08) 0 2px, transparent 3px) 0 0 / 26px 26px, radial-gradient(circle at 70% 65%, rgb(255 255 255 / 0.05) 0 2px, transparent 3px) 13px 13px / 26px 26px, linear-gradient(180deg, #7b5532, #6c4a29)',
      },
      header: header('#5b4228', '#f0e2c8', '#cbb794', '#46331f'),
      paper: paper({
        ink: '#3a2b18',
        inkSoft: '#6b5334',
        well: '#e9d9b8',
        line: '#dcc8a2',
        lineStrong: '#bfa478',
        surface: '#f7ecd2',
        focus: '#8a5a08',
      }),
    },
    dark: {
      // Cork by lamplight: deep cork, paper cards dimmed but still paper.
      panel: {
        '--color-canvas': '#4a3620',
        '--color-surface': '#d9c8a6',
        '--color-surface-2': 'rgb(0 0 0 / 0.18)',
        '--color-line': '#5e4527',
        '--color-line-strong': '#78592f',
        '--color-ink': '#ecdcbc',
        '--color-ink-soft': '#c9b48c',
        '--color-ink-faint': '#c9b48c',
        '--color-focus': '#e0b257',
        '--radius-panel': '0.375rem',
        '--radius-control': '0.375rem',
        '--shadow-soft': '0 2px 5px rgb(0 0 0 / 0.45)',
        background:
          'radial-gradient(circle at 30% 30%, rgb(0 0 0 / 0.12) 0 2px, transparent 3px) 0 0 / 26px 26px, radial-gradient(circle at 70% 65%, rgb(255 255 255 / 0.04) 0 2px, transparent 3px) 13px 13px / 26px 26px, linear-gradient(180deg, #52391f, #422d16)',
      },
      header: header('#33230f', '#e8d8b8', '#b9a67f', '#261a0b'),
      paper: paper({
        ink: '#33250f',
        inkSoft: '#615030',
        well: '#c6b28a',
        line: '#bfa97f',
        lineStrong: '#a38c60',
        surface: '#d9c8a6',
        focus: '#7a4f06',
      }),
    },
  },
  quotes: {
    light: {
      // The gallery wall: warm plaster and framed paper.
      panel: {
        '--color-canvas': '#cb9d8e',
        '--color-surface': '#fbf4e4',
        '--color-surface-2': 'rgb(255 255 255 / 0.22)',
        '--color-line': '#a5766b',
        '--color-line-strong': '#8c5f53',
        '--color-ink': '#3f2b25',
        '--color-ink-soft': '#4f342c',
        '--color-ink-faint': '#4f342c',
        '--color-focus': '#5a3a06',
        '--radius-panel': '0.25rem',
        '--shadow-soft': '0 3px 8px rgb(60 30 20 / 0.30)',
        background: 'linear-gradient(180deg, #cfa294, #c99a8a)',
      },
      header: header('#7e4a40', '#f7e9dc', '#dbbfb2', '#63392f'),
      paper: paper({
        ink: '#3f2b25',
        inkSoft: '#7b5c52',
        well: '#f0e4cc',
        line: '#e4d3b9',
        lineStrong: '#cdb79a',
        surface: '#fbf4e4',
        focus: '#9a6a10',
      }),
    },
    dark: {
      // The gallery after hours: deep plaster, frames catching lamplight.
      panel: {
        '--color-canvas': '#463029',
        '--color-surface': '#e3d3ba',
        '--color-surface-2': 'rgb(0 0 0 / 0.18)',
        '--color-line': '#5c3f35',
        '--color-line-strong': '#775145',
        '--color-ink': '#f1e1d2',
        '--color-ink-soft': '#cdb2a2',
        '--color-ink-faint': '#cdb2a2',
        '--color-focus': '#e0b257',
        '--radius-panel': '0.25rem',
        '--shadow-soft': '0 3px 8px rgb(0 0 0 / 0.45)',
        background: 'linear-gradient(180deg, #4a332b, #3d2a23)',
      },
      header: header('#33201a', '#eddccb', '#c3a795', '#26160f'),
      paper: paper({
        ink: '#38251e',
        inkSoft: '#6b4f43',
        well: '#d2bfa0',
        line: '#cbb698',
        lineStrong: '#b09a7c',
        surface: '#e3d3ba',
        focus: '#8a5a08',
      }),
    },
  },
  schedule: {
    light: {
      // The wall clock: a pale clock face, the hours ruled faintly round it.
      panel: {
        '--color-canvas': '#eef3f2',
        '--color-surface': '#ffffff',
        '--color-surface-2': '#e2ecea',
        '--color-line': '#c7d8d5',
        '--color-line-strong': '#a5c0bc',
        '--color-ink': '#22383b',
        '--color-ink-soft': '#4f6a6d',
        '--color-ink-faint': '#4f6a6d',
        background: 'radial-gradient(140% 90% at 50% 0%, #f4f8f7, #eef3f2 55%, #e4ecea)',
      },
      header: header('#2f6f78', '#eef7f8', '#c4dfe2', '#255a62'),
    },
    dark: {
      // The clock at night: a deep teal face.
      panel: {
        '--color-canvas': '#162123',
        '--color-surface': '#1f2d30',
        '--color-surface-2': '#283a3d',
        '--color-line': '#34494d',
        '--color-line-strong': '#4a6468',
        '--color-ink': '#dbeced',
        '--color-ink-soft': '#9cb8bb',
        '--color-ink-faint': '#9cb8bb',
        background: 'radial-gradient(140% 90% at 50% 0%, #1a2a2d, #172325 55%, #121b1d)',
      },
      header: header('#1d3f45', '#e2f1f2', '#a9c7ca', '#163237'),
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
        '--color-ink-soft': '#6e5862',
        '--color-ink-faint': '#6e5862',
        '--radius-panel': '0.5rem',
        background: 'linear-gradient(180deg, #efe6e0, #e6dad3)',
      },
      header: header('#8e3b5e', '#fbeef3', '#e3c3d1', '#73304c'),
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
        '--color-ink-faint': '#bea3af',
        '--radius-panel': '0.5rem',
        background: 'linear-gradient(180deg, #281b21, #20151a)',
      },
      header: header('#4f2236', '#f5e6ec', '#d2b2c0', '#3c1828'),
    },
  },
}

const plain: OverlayTheme = { panel: {}, header: {} }

/**
 * The material an overlay opens onto. Clear mode has no room objects to
 * echo — the modules float on glass over the user's own picture — so there
 * every overlay is plain, and the panel turns to glass itself.
 */
export function getOverlayTheme(targetId: string, applied: AppliedTheme, clear = false): OverlayTheme {
  if (clear) return plain
  return themes[targetId]?.[applied] ?? plain
}

/** Whether this overlay opens onto a material of its own (its header then draws the icon in its own ink). */
export function hasMaterial(theme: OverlayTheme): boolean {
  return theme !== plain
}
