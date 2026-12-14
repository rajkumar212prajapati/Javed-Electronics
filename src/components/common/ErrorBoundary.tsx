import React from 'react';
import { AlertTriangle, RefreshCw, Home, RotateCcw } from 'lucide-react';
import { clearStaleAppCachesAndReload, isChunkOrModuleLoadError } from '../../utils/lazyWithRetry';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  sectionName?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isChunkError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '', isChunkError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const message = error?.message || 'An unexpected rendering error occurred.';
    return {
      hasError: true,
      errorMessage: message,
      isChunkError: isChunkOrModuleLoadError(error),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[ErrorBoundary:${this.props.sectionName || 'App'}]`, error, info.componentStack);
    if (typeof window !== 'undefined' && isChunkOrModuleLoadError(error)) {
      void clearStaleAppCachesAndReload(false);
    }
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: '', isChunkError: false });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  handleHardReload = (): void => {
    void clearStaleAppCachesAndReload(true);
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
                {this.state.isChunkError
                  ? 'A newer version of this portal was deployed or cached assets expired. Clear cache and reload below to load the latest workspace.'
                  : 'This screen could not be rendered cleanly. Your saved data is safe — try recovering below or reload the page.'}
              </p>
              {this.state.errorMessage && (
                <details className="text-left pt-1">
                  <summary className="text-[11px] font-semibold text-slate-500 cursor-pointer select-none text-center hover:text-slate-700">
                    Technical details
                  </summary>
                  <p className="mt-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-mono text-slate-700 break-words">
                    {this.state.errorMessage}
                  </p>
                </details>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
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
                onClick={this.handleHardReload}
                className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {this.state.isChunkError ? (
                  <RotateCcw className="w-3.5 h-3.5" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{this.state.isChunkError ? 'Clear Cache & Reload' : 'Reload Page'}</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
