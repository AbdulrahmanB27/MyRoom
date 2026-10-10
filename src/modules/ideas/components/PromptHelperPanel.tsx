import { Check, Copy, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { copyText } from '@/core/utils/clipboard'
import { Button, Panel, SectionHeader } from '@/design/components'
import { cn } from '@/design/cn'
import { promptTemplates } from '../utils/promptTemplates'
import type { Idea } from '../schema'

/**
 * Prompt-copy helpers: pick an angle, get a ready-to-paste prompt built
 * from the idea's content. Copied, never executed — no built-in AI in V1.
 */
export function PromptHelperPanel({ idea }: { idea: Idea }) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const active = promptTemplates.find((template) => template.id === activeId)
  const promptText = active?.build(idea)

  async function copy() {
    if (!promptText || !(await copyText(promptText))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Panel>
      <SectionHeader
        title="Prompt helpers"
        description="Copy a structured prompt to push this idea further in any AI tool."
      />
      <div className="mt-4 flex flex-wrap gap-2">
        {promptTemplates.map((template) => (
          <button
            key={template.id}
            type="button"
            data-tip={template.description}
            onClick={() => {
              setActiveId(template.id === activeId ? null : template.id)
              setCopied(false)
            }}
            className={cn(
              'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-150',
              template.id === activeId
                ? 'border-[color:var(--color-ideas)] bg-[color:var(--color-ideas)]/10 text-ink'
                : 'border-line text-ink-soft hover:border-line-strong hover:text-ink',
            )}
          >
            <Sparkles className="size-3" />
            {template.label}
          </button>
        ))}
      </div>
      {promptText && (
        <div className="mt-4 space-y-2">
          <pre className="max-h-64 overflow-auto rounded-control border border-line bg-surface-2/60 p-3 text-xs leading-relaxed whitespace-pre-wrap text-ink">
            {promptText}
          </pre>
          <Button size="sm" variant="primary" onClick={copy}>
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? 'Copied' : 'Copy prompt'}
          </Button>
        </div>
      )}
    </Panel>
  )
}
