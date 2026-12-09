import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught ErrorBoundary exception:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7FAF8] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-emerald-900/10 rounded-xl p-8">
            <div className="w-11 h-11 rounded-lg bg-[#FCE8E8] text-[#991B1B] flex items-center justify-center mb-5">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-[#263B30] mb-2">
              সিস্টেমে সাময়িক ত্রুটি দেখা দিয়েছে / Unexpected Error
            </h1>
            <p className="text-sm text-[#263B30]/75 leading-relaxed mb-5">
              An unexpected operation or permission error interrupted this view. Please reset the view or return to the portal homepage.
            </p>
            <div className="bg-[#F7FAF8] border border-emerald-900/10 rounded-lg p-3 text-xs font-mono text-[#263B30]/80 break-words mb-6">
              {this.state.errorMessage || 'Operation interrupted'}
            </div>
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16834A] text-white text-sm font-medium hover:bg-[#126B3C] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              আবার চেষ্টা করুন / Reload View
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
