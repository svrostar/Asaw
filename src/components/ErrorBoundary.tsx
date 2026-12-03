import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Terjadi kesalahan saat memuat bracket.',
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#07060f] text-[#ecebff] p-6">
          <div className="max-w-md w-full rounded-2xl border border-rose-400/30 bg-[#15122c] p-6 text-center shadow-2xl">
            <h2 className="text-xl font-bold text-rose-300 mb-2">Koneksi Data Bermasalah</h2>
            <p className="text-sm text-[#9591bd] mb-5">
              Aplikasi mengalami kendala saat membaca atau menyimpan data turnamen. Silakan muat ulang halaman.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-gradient-to-br from-[#4f7bff] to-[#8b5cf6] text-white font-bold text-sm cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
