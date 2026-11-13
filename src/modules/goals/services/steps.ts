import type { Milestone } from '../schema'

/**
 * A goal's roadmap as a tree: steps, their sub-steps, theirs, as deep as
 * a goal needs breaking down. Milestones are stored flat (parentId points
 * up); this is the one place that shapes them and says what is done.
 */
export interface StepNode {
  step: Milestone
  children: StepNode[]
  /** 0–1. A step with sub-steps is as far along as its sub-steps on average. */
  progress: number
  /** A leaf: its own checkbox. A step with sub-steps: all of them done. */
  done: boolean
}

/** Roadmap order among siblings; the same order everywhere (tree, moves, renumbering). */
function inOrder(a: Milestone, b: Milestone): number {
  return a.orderIndex - b.orderIndex || a.createdAt.localeCompare(b.createdAt)
}

/**
 * The roadmap as a tree, siblings in order. A step whose parent is gone
 * (deleted on another device), or that sits in a loop of parents (data
 * edited by hand), surfaces at the top level rather than vanish — and the
 * service moves and renumbers it there too, since it reads this same tree.
 */
export function stepTree(milestones: Milestone[]): StepNode[] {
  const ids = new Set(milestones.map((milestone) => milestone.id))
  const byParent = new Map<string, Milestone[]>()
  for (const milestone of milestones) {
    const parent =
      milestone.parentId && milestone.parentId !== milestone.id && ids.has(milestone.parentId) ? milestone.parentId : ''
    byParent.set(parent, [...(byParent.get(parent) ?? []), milestone])
  }
  const placed = new Set<string>()
  const build = (step: Milestone): StepNode => {
    placed.add(step.id)
    const children: StepNode[] = []
    for (const child of [...(byParent.get(step.id) ?? [])].sort(inOrder)) {
      if (!placed.has(child.id)) children.push(build(child))
    }
    if (children.length === 0) return { step, children, progress: step.completed ? 1 : 0, done: step.completed }
    return { step, children, progress: progressOf(children), done: children.every((child) => child.done) }
  }
  const roots: StepNode[] = []
  for (const step of [...(byParent.get('') ?? [])].sort(inOrder)) {
    if (!placed.has(step.id)) roots.push(build(step))
  }
  // Steps in a loop of parents hang off no root: the first of each loop becomes one.
  for (const step of [...milestones].sort(inOrder)) {
    if (!placed.has(step.id)) roots.push(build(step))
  }
  return roots
}

/**
 * How far along a list of steps is, 0–1: each step weighs the same as its
 * siblings, however finely it is broken down — splitting one step into ten
 * sub-steps never makes the others count for less.
 */
export function progressOf(nodes: StepNode[]): number {
  if (nodes.length === 0) return 0
  return nodes.reduce((sum, node) => sum + node.progress, 0) / nodes.length
}

/** Progress as a whole percent: 100 only when all is done, and at least 1 once anything is. */
export function asPercent(progress: number, done: boolean): number {
  if (done) return 100
  return Math.min(99, Math.max(progress > 0 ? 1 : 0, Math.round(progress * 100)))
}

/** A goal's progress as a whole percent (see `asPercent`). */
export function percentOf(nodes: StepNode[]): number {
  return asPercent(progressOf(nodes), nodes.length > 0 && nodes.every((node) => node.done))
}

/** The list of steps one step is among — its parent's sub-steps, or the top level. */
export function siblingsOf(nodes: StepNode[], id: string): StepNode[] | undefined {
  if (nodes.some((node) => node.step.id === id)) return nodes
  for (const node of nodes) {
    const found = siblingsOf(node.children, id)
    if (found) return found
  }
  return undefined
}

/** The next thing to do: the first unfinished step with nothing left to break down, in roadmap order. */
export function nextStep(nodes: StepNode[]): Milestone | undefined {
  for (const node of nodes) {
    if (node.done) continue
    return node.children.length > 0 ? (nextStep(node.children) ?? node.step) : node.step
  }
  return undefined
}

/**
 * What is left to do, in roadmap order: every unfinished step with nothing
 * left to break down (the first is `nextStep`'s), each with the step it
 * breaks down, if any — the context a sub-step's title often needs.
 */
export function openSteps(nodes: StepNode[], parent?: Milestone): { node: StepNode; parent?: Milestone }[] {
  return nodes.flatMap((node) => {
    if (node.done) return []
    return node.children.length > 0 ? openSteps(node.children, node.step) : [{ node, parent }]
  })
}

/** Every step in the tree, sub-steps included. */
export function countSteps(nodes: StepNode[]): number {
  return nodes.reduce((sum, node) => sum + 1 + countSteps(node.children), 0)
}

export function findStep(nodes: StepNode[], id: string): StepNode | undefined {
  for (const node of nodes) {
    if (node.step.id === id) return node
    const found = findStep(node.children, id)
    if (found) return found
  }
  return undefined
}

/** A step and everything under it. */
export function subtree(node: StepNode): Milestone[] {
  return [node.step, ...node.children.flatMap(subtree)]
}

/**
 * Stored completion that disagrees with the tree: a step with sub-steps is
 * done exactly when they all are. Kept in storage too, so anything that
 * reads the flat list (an older MyRoom, an agent) sees the same answer.
 */
export function staleFlags(nodes: StepNode[]): { id: string; completed: boolean }[] {
  return nodes.flatMap((node) => [
    ...staleFlags(node.children),
    ...(node.children.length > 0 && node.step.completed !== node.done ? [{ id: node.step.id, completed: node.done }] : []),
  ])
}
