import { Component, type ReactNode } from 'react';
import { forget } from '@/lib/resource';

interface Props {
  children: ReactNode;
}
interface State {
  failed: boolean;
}

/**
 * Catches a failed chunk load (most often: offline and this record was never opened,
 * or a new version was deployed while the page was open) and offers a way forward.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  private retry = () => {
    forget();
    this.setState({ failed: false });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="panel brackets brackets--amber p-8" role="alert" data-testid="load-error">
        <div className="index-label index-label--amber">LOAD FAILED // RECORD NOT AVAILABLE</div>
        <h1 className="mt-2 text-3xl">This record could not be loaded</h1>
        <p className="mt-3 max-w-xl text-secondary">
          The text for this page is fetched the first time you open it. If you are offline, pages you have already read
          still work. If the atlas was updated while this tab was open, reload to pick up the new version.
        </p>
        <div className="mt-6 flex gap-2">
          <button type="button" className="btn" onClick={this.retry}>
            Try again
          </button>
          <button type="button" className="btn" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </div>
    );
  }
}
