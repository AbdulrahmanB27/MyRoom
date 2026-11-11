import { Check, ChevronRight, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { copyText } from '@/core/utils/clipboard'
import { Panel, SectionHeader } from '@/design/components'
import { cn } from '@/design/cn'
import { promptTemplates } from '../utils/promptTemplates'
import type { Idea } from '../schema'

/**
 * Prompt-copy helpers: one click on an angle copies a ready-to-paste prompt
 * built from the idea's content. Copied, never executed — no built-in AI in
 * V1. The prompt itself waits behind 'Show the prompt' for whoever wants to read it.
 */
export function PromptHelperPanel({ idea }: { idea: Idea }) {
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(null)
  const chosen = promptTemplates.find((template) => template.id === chosenId)
  const promptText = chosen?.build(idea)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  async function copy(templateId: string) {
    const template = promptTemplates.find((candidate) => candidate.id === templateId)
    if (!template) return
    setChosenId(template.id)
    const copied = await copyText(template.build(idea))
    if (timer.current) clearTimeout(timer.current)
    // No clipboard (blocked, or an old browser): the prompt opens below to copy by hand.
    setFailed(!copied)
    setCopiedId(copied ? template.id : null)
    if (copied) timer.current = setTimeout(() => setCopiedId(null), 1500)
  }

  return (
    <Panel>
      <SectionHeader
        title="Prompt helpers"
        description="One click copies a prompt built from this idea — paste it into any AI tool."
      />
      <div className="mt-4 flex flex-wrap gap-2 pointer-coarse:gap-y-3">
        {promptTemplates.map((template) => {
          const copied = copiedId === template.id
          return (
            <button
              key={template.id}
              type="button"
              data-tip={template.description}
              onClick={() => void copy(template.id)}
              className={cn(
                'relative flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-150',
                // A finger-sized hit area around the small chip.
                "pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-1.5 pointer-coarse:before:content-['']",
                template.id === chosenId
                  ? 'border-[color:var(--color-ideas)] bg-[color:var(--color-ideas)]/10 text-ink'
                  : 'border-line text-ink-soft hover:border-line-strong hover:text-ink',
              )}
            >
              {copied ? <Check className="size-3" /> : <Sparkles className="size-3" />}
              {/* Both labels share one cell, so 'Copied' never changes the chip's width. */}
              <span className="grid">
                <span className={cn('col-start-1 row-start-1', copied && 'invisible')}>{template.label}</span>
                <span aria-hidden className={cn('col-start-1 row-start-1', !copied && 'invisible')}>
                  Copied
                </span>
              </span>
            </button>
          )
        })}
      </div>
      <span role="status" className="sr-only">
        {copiedId ? 'Prompt copied' : failed ? "Couldn't copy — the prompt is shown below" : ''}
      </span>
      {promptText && (
        <details className="group mt-4" open={failed || undefined}>
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-control text-xs text-ink-soft hover:text-ink [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-3.5 transition-transform duration-150 group-open:rotate-90" />
            Show the prompt
          </summary>
          {failed && <p className="mt-2 text-xs text-ink-soft">The clipboard couldn't be reached — copy it from here.</p>}
          <pre className="mt-2 max-h-64 overflow-auto rounded-control border border-line bg-surface-2/60 p-3 text-xs leading-relaxed whitespace-pre-wrap text-ink">
            {promptText}
          </pre>
        </details>
      )}
    </Panel>
  )
}
