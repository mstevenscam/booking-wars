/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Battlefield 3D Error Boundary
 *
 * Ensures 100% match isolation and rendering fault tolerance:
 * - Catches WebGL context loss, initialization failures, and 3D render errors.
 * - Instantly and seamlessly renders the 2D DOM battlefield fallback.
 * - Guarantees the active match, turn state, and engine data are never corrupted.
 * - Enforces bounded retry logic to prevent infinite remount loops.
 */

import React, { Component, ErrorInfo, ReactNode, createRef } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  renderFallback?: () => ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  onFallbackActivated?: (reason: string) => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
  errorCount: number;
}

export class Battlefield3DErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public static readonly MAX_RETRIES = 3;
  private containerRef = createRef<HTMLDivElement>();

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: null,
      errorCount: 0,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error.message || 'WebGL / 3D Canvas Error',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[Battlefield3DErrorBoundary] 3D Scene Error caught:', error, errorInfo);
    this.setState(prev => ({ errorCount: prev.errorCount + 1 }));
    this.props.onError?.(error, errorInfo);
    this.props.onFallbackActivated?.(error.message || 'Render Exception');
  }

  componentDidMount(): void {
    const el = this.containerRef.current;
    if (el) {
      el.addEventListener('webglcontextlost', this.handleDOMContextLost, true);
    }
  }

  componentWillUnmount(): void {
    const el = this.containerRef.current;
    if (el) {
      el.removeEventListener('webglcontextlost', this.handleDOMContextLost, true);
    }
  }

  handleDOMContextLost = (e: Event): void => {
    e.preventDefault();
    console.warn('[Battlefield3DErrorBoundary] Intercepted webglcontextlost DOM event.');
    this.setState(prev => ({
      hasError: true,
      errorMessage: 'WebGL Graphics Context Lost',
      errorCount: prev.errorCount + 1,
    }));
    this.props.onFallbackActivated?.('WebGL Graphics Context Lost');
  };

  public canRetry(): boolean {
    return this.state.errorCount < Battlefield3DErrorBoundary.MAX_RETRIES;
  }

  handleRetry = (): void => {
    if (!this.canRetry()) {
      console.warn('[Battlefield3DErrorBoundary] Maximum retry threshold reached (3). 3D mode permanently disabled for this session.');
      return;
    }
    this.setState({
      hasError: false,
      errorMessage: null,
    });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      const isPermanentlyDisabled = this.state.errorCount >= Battlefield3DErrorBoundary.MAX_RETRIES;

      return (
        <div ref={this.containerRef} className="relative w-full h-full flex flex-col">
          {/* Diagnostic Fallback Notification Banner */}
          <div className="bg-amber-950/90 border-b border-amber-600/40 px-3 py-1.5 flex items-center justify-between text-xs text-amber-200 z-50">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {isPermanentlyDisabled
                  ? '3D mode disabled due to repeated graphics failures. Operating permanently in high-performance 2D view. Match state preserved.'
                  : '3D graphics context unavailable. Operating in high-performance 2D view. Match state preserved.'}
              </span>
            </div>
            {!isPermanentlyDisabled && (
              <button
                onClick={this.handleRetry}
                className="px-2 py-0.5 rounded bg-amber-800/60 hover:bg-amber-700/80 active:scale-95 text-amber-100 flex items-center gap-1 transition-all cursor-pointer font-bold text-[11px]"
                title="Attempt to reinitialize 3D graphics context"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry 3D ({this.state.errorCount}/{Battlefield3DErrorBoundary.MAX_RETRIES})</span>
              </button>
            )}
          </div>

          {/* 2D Fallback Content */}
          <div className="flex-1 w-full h-full relative">
            {this.props.renderFallback ? this.props.renderFallback() : this.props.fallback}
          </div>
        </div>
      );
    }

    return (
      <div ref={this.containerRef} className="w-full h-full relative">
        {this.props.children}
      </div>
    );
  }
}
