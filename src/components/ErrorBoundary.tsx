import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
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

  private handleReload = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    const isQuota = this.state.message.toLowerCase().includes('quota exceeded');
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#DCE4EE] rounded-xl p-8 text-center">
          <div className="w-11 h-11 rounded-full bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold text-[#0F172A] mb-2">
            {isQuota ? 'Daily Database Quota Reached' : 'Something went wrong'}
          </h1>
          <p className="text-sm text-[#475569] mb-6 leading-relaxed">
            {isQuota
              ? 'Firestore free-tier daily quota resets at midnight Pacific time. Please retry after reset.'
              : 'We hit an unexpected issue while loading this view. Reloading usually resolves it.'}
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Reload Page
          </button>
        </div>
      </div>
    );
  }
}
