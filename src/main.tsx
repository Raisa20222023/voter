import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw = error instanceof Error ? error.message : String(error || '');
    return { hasError: true, message: raw };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AppErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#f4f7f6] p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#dce8e3] shadow-lg p-6 text-center space-y-3">
            <h1 className="text-lg font-extrabold text-[#0b3b44]">
              অ্যাপ লোড করতে সাময়িক সমস্যা হয়েছে
            </h1>
            <p className="text-xs font-semibold text-[#475569] leading-relaxed">
              অনুগ্রহ করে পেজটি রিলোড করুন। সমস্যা অব্যাহত থাকলে অ্যাডমিনের সাথে যোগাযোগ করুন।
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#0e7a5f] hover:bg-[#0b5563] text-white text-xs font-extrabold"
            >
              আবার চেষ্টা করুন
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);

// Lets Android and Windows install the site as an app. Skipped in development so
// cached files never hide local edits.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
