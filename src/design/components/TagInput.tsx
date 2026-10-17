import { X } from 'lucide-react'
import { useDraftState } from '@/core/drafts/useDraft'
import { Input } from './Input'
import { Tag } from './Tag'

/** Tags as chips plus a field for the next one; with `draftKey`, a half-typed tag survives leaving. */
export function TagInput({ tags, onChange, draftKey = '' }: {
  tags: string[]
  onChange: (tags: string[]) => void
  draftKey?: string
}) {
  const [draft, setDraft] = useDraftState(draftKey, '')

  function add() {
    const tag = draft.trim().replace(/,+$/, '')
    if (tag && !tags.some((existing) => existing.toLowerCase() === tag.toLowerCase())) {
      onChange([...tags, tag])
    }
    setDraft('')
  }

  return (
    <div>
      {tags.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <Tag key={tag} className="gap-1.5">
              {tag}
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                onClick={() => onChange(tags.filter((existing) => existing !== tag))}
                className="-mr-1 flex size-5 items-center justify-center rounded-full text-ink-soft hover:bg-line hover:text-ink pointer-coarse:size-7"
              >
                <X className="size-3" />
              </button>
            </Tag>
          ))}
        </div>
      )}
      <Input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ',') {
            event.preventDefault()
            add()
          } else if (event.key === 'Escape' && draft) {
            // Escape abandons a half-typed tag (leaving would add it, on blur); the next one leaves.
            event.preventDefault()
            setDraft('')
          }
        }}
        onBlur={add}
        placeholder="Add a tag and press Enter"
        aria-label="Add tag"
      />
    </div>
  )
}
