import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { isChunkLoadError } from '../utils/lazyRecovery';

interface Props {
  children: ReactNode;
  resetKey?: string;
  variant?: 'fullscreen' | 'inline';
  onNavigateHome?: () => void;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('HIIDOCTORS ErrorBoundary:', error, info);
  }

  public componentDidUpdate(prevProps: Props): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  private handleReload = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    const isQuota = this.state.message.toLowerCase().includes('quota exceeded');
    const isChunk = isChunkLoadError(this.state.message);
    const isInline = this.props.variant === 'inline';

    return (
      <div
        className={
          isInline
            ? 'max-w-[600px] mx-auto px-4 sm:px-6 py-12 flex items-center justify-center'
            : 'min-h-screen bg-[#F4F7FB] flex items-center justify-center p-6'
        }
      >
        <div className="max-w-md w-full bg-white border border-[#DCE4EE] rounded-xl p-6 sm:p-8 text-center">
          <div className="w-11 h-11 rounded-full bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold text-[#0F172A] mb-2">
            {isQuota
              ? 'Daily Database Quota Reached'
              : isChunk
                ? 'This view needs a quick reload'
                : 'Something went wrong'}
          </h1>
          <p className="text-sm text-[#475569] mb-6 leading-relaxed">
            {isQuota
              ? 'Firestore free-tier daily quota resets at midnight Pacific time. Please retry after reset.'
              : isChunk
                ? 'A connection interruption or recent update prevented this page module from loading. Reload to fetch the latest version, or switch to another tab.'
                : 'We hit an unexpected issue while loading this view. Try again or navigate to another section.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {isInline && !isChunk && !isQuota && (
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                Try Again
              </button>
            )}
            <button
              type="button"
              onClick={this.handleReload}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                isInline && !isChunk && !isQuota
                  ? 'border border-[#CBD5E1] text-[#334155] hover:bg-[#F4F7FB]'
                  : 'bg-[#0B5ED7] text-white hover:bg-[#084298]'
              }`}
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Reload Page
            </button>
            {isInline && this.props.onNavigateHome && (
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  this.props.onNavigateHome?.();
                }}
                className="px-5 py-2.5 rounded-lg border border-[#CBD5E1] text-[#334155] text-sm font-medium hover:bg-[#F4F7FB] transition-colors cursor-pointer"
              >
                Go to Feed
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
