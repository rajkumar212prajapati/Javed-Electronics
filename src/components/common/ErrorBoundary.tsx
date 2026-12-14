import React from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  sectionName?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[ErrorBoundary:${this.props.sectionName || 'App'}]`, error, info.componentStack);
    if (typeof window !== 'undefined') {
      const msg = error?.message || '';
      const isStaleChunkOrReactMismatch =
        /reading '(useState|useEffect|useContext|useRef|useMemo|useCallback)'|Invalid hook call|Failed to fetch dynamically imported module|Importing a module script failed/i.test(
          msg
        );
      if (isStaleChunkOrReactMismatch) {
        try {
          const lastReload = Number(window.sessionStorage.getItem('je_chunk_reload_ts') || '0');
          if (Date.now() - lastReload > 15000) {
            window.sessionStorage.setItem('je_chunk_reload_ts', String(Date.now()));
            window.location.reload();
          }
        } catch {
          // Ignore storage restrictions and keep fallback UI visible
        }
      }
    }
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  handleReload = (): void => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="min-h-[45vh] w-full flex items-center justify-center p-6 bg-slate-50"
        >
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-extrabold text-slate-900">
                {this.props.sectionName
                  ? `${this.props.sectionName} encountered an issue`
                  : 'Something went wrong'}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                This screen could not be rendered cleanly. Your saved data is safe — try recovering below or reload the page.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleRetry}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Try Again</span>
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload Page</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
