import { Component, type ErrorInfo, type ReactNode } from 'react'
import { useT } from '../i18n'

interface Props {
  children: ReactNode
  /** Defaults to reloading the page; injectable for tests. */
  onReload?: () => void
}

function ErrorFallback({ onReload }: { onReload: () => void }) {
  const { t } = useT()
  return (
    <div className="app error-screen" role="alert">
      <p>{t('error.message')}</p>
      <button type="button" className="btn" onClick={onReload}>
        {t('error.reload')}
      </button>
    </div>
  )
}

/**
 * Top-level safety net: a render error anywhere shows a short message and a
 * reload button instead of an unmounted (blank) root. Stored data is not touched.
 */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('render error', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <ErrorFallback onReload={this.props.onReload ?? (() => window.location.reload())} />
  }
}
