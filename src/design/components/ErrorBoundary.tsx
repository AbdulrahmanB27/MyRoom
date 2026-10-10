import { Component, type ReactNode } from 'react'
import { Button } from './Button'

interface ErrorBoundaryProps {
  /** Named in the fallback message, e.g. a module or view name. */
  label: string
  children: ReactNode
  /**
   * A change of this value tries again on its own — a widget card that
   * failed on half-written data recovers at the next refresh instead of
   * showing its error until someone clicks.
   */
  resetKey?: string | number
}

interface ErrorBoundaryState {
  error?: Error
}

/**
 * Catches render errors so one broken view never blanks the whole app —
 * essential in room mode, where the wallpaper must always survive.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {}

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidUpdate(previous: ErrorBoundaryProps) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: undefined })
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="rounded-panel border border-line bg-surface p-6 text-center text-ink">
        <p className="text-sm font-medium">{this.props.label} hit an error.</p>
        <p className="mx-auto mt-1 max-w-md truncate text-xs text-ink-soft">{this.state.error.message}</p>
        <div className="mt-4 flex justify-center gap-2">
          <Button size="sm" onClick={() => this.setState({ error: undefined })}>
            Try again
          </Button>
          <Button size="sm" variant="ghost" onClick={() => window.location.reload()}>
            Reload
          </Button>
        </div>
      </div>
    )
  }
}
