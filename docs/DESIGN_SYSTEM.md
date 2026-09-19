# Design System and UI Language

## Goal

Create one visual language that supports:

- room mode
- simple mode
- standalone modules

while keeping the whole product coherent.

## Design Philosophy

The product should feel like a personal workspace.

The tone should be:

- calm
- grounded
- tactile
- modern
- organized without feeling sterile

Core principle:

Physical inspiration, digital discipline.

## Shell Roles

### Room Mode
Most expressive shell.

Should feel:

- spatial
- ambient
- reactive
- dashboard-like

### Simple Mode
Most practical shell.

Should feel:

- fast
- readable
- structured
- efficient

### Standalone Modules
Most focused shell.

Should feel:

- self-contained
- slightly module-led
- clearly part of the same ecosystem

## Color System

Use:

- warm neutral base palette
- restrained module accent colors
- readable surfaces with strong contrast

Two themes share one token set (`@theme` variables in `src/styles/index.css`):
warm-light (paper by day) and warm-dark (the same study after sundown —
near-black warm browns, cream ink, accents lifted for contrast). The theme
controller (`src/core/theme/`) applies light / dark / auto (system) /
daylight (by the clock) via `<html data-theme>`. Components must style
through tokens only, so both themes come for free.

### Suggested Module Accents

- Ideas: amber or gold
- Tasks: blue
- Habits: green
- Goals: purple
- Quotes: rose or orange

Module accents should be used for:

- active tabs
- icons
- badges
- highlights
- widget accents

Not for full-screen color flooding.

## Typography

Use one primary sans-serif for core UI.

Possible second style only for light display use in room elements such as:

- wall labels
- posters
- decorative headings

Keep:

- body text consistent
- labels readable
- hierarchy clear

## Layout and Spacing

The interface should feel calm and deliberate.

Use:

- generous but disciplined spacing
- strong alignment
- clear grouping
- consistent panel padding

## Shape and Depth

Preferred:

- medium to large radius
- soft shadows
- subtle borders
- layered surfaces

Avoid:

- harsh enterprise cards
- toy-like over-rounding
- heavy glass effects everywhere

## Motion Philosophy

Fast for interaction.
Slow for environment.
Never blocking.

### Good Motion

- hover lift
- subtle glow
- panel slide
- fade
- slight scale
- ambient lighting changes

### Avoid

- long transitions
- fake camera travel
- bouncy motion for common actions
- anything that delays simple tasks

## Shared Component Expectations

All modules should prefer shared components for:

- buttons
- icon buttons
- inputs
- search bars
- tags and chips
- tabs
- cards
- panels
- modals
- drawers
- widgets
- charts
- calendar cells
- empty states
- tooltips: any icon-only control says what it does on hover or focus
  through `data-tip="…"` (`IconButton` does this from its label). The
  tooltip is drawn in the page (`[data-tip]` in `src/styles/index.css`),
  never with the `title` attribute — native tooltips are separate windows
  that don't surface inside the desktop wallpaper layer.

## Widget Design Rules

Widgets should:

- show live or relevant preview content
- open instantly
- be readable at a glance
- carry module identity clearly

## Room UI Rules

The room is part of the UI, not just illustration.

Requirements:

- interactive objects must have clear affordance
- hit areas should be larger than visible objects
- only important objects should be clickable
- global controls should remain outside the fiction of the room

## Simple Mode Rules

Simple mode should use the same system but reduce decorative weight.

It should prioritize:

- scannability
- workflow speed
- accessibility
- cleaner structure

## Standalone Module Rules

Standalone modules may lean slightly more into module identity, but must still use:

- shared tokens
- shared spacing
- shared button and panel styles
- shared interaction patterns

## Accessibility Rules

Always support:

- readable contrast
- large enough tap targets
- keyboard access where relevant
- reduced motion option later
- a non-room path to every important feature
