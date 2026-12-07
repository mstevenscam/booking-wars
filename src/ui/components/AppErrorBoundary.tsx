import React from 'react';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Root safety boundary protecting BOOKING WARS against unhandled render exceptions
 * without touching saved decks, Story progress, or Archive IndexedDB stores.
 */
export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('[AppErrorBoundary] Unhandled application error:', error, errorInfo);
  }

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleRecoverHome = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          data-testid="app-error-boundary"
          className="min-h-screen w-full bg-[#070a0f] text-slate-100 flex items-center justify-center p-6"
        >
          <div className="max-w-lg w-full rounded-2xl border border-[#d4af37]/40 bg-[#0d111a] p-6 sm:p-8 shadow-2xl space-y-4">
            <div className="text-[11px] font-black uppercase tracking-[0.2em] text-amber-400">
              Booking Centre Recovery Console
            </div>
            <h1 className="text-xl font-black text-slate-100 tracking-wide">
              Unexpected Application Error
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              An unexpected interface error occurred. Your saved decks, card archive, and Story Mode
              progress remain intact.
            </p>
            {this.state.errorMessage && (
              <details className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs text-rose-300">
                <summary className="cursor-pointer font-semibold text-slate-300">
                  Technical Error Details
                </summary>
                <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-[11px] text-rose-200">
                  {this.state.errorMessage}
                </pre>
              </details>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleRecoverHome}
                className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-bold text-slate-200 cursor-pointer"
              >
                Try Recovering View
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="px-4 py-2 rounded-lg bg-gradient-to-b from-[#e7c86e] to-[#b8860b] text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer"
              >
                Reload Application
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
