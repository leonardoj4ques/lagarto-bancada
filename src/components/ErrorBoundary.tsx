import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { clearCmvDraftFromStorage, clearDraftFromStorage } from '../utils/storage';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('LAGARTO UI ErrorBoundary:', error, info.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleClearDraftAndReload = () => {
    clearDraftFromStorage();
    clearCmvDraftFromStorage();
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-[100dvh] bg-paper text-ink flex items-center justify-center p-4">
        <div role="alert" className="w-full max-w-md lagarto-card p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold uppercase tracking-[0.04em] text-ink leading-none">
                Algo saiu do esperado
              </h1>
              <p className="text-sm text-muted leading-relaxed">
                Ocorreu uma falha inesperada na interface. Seus lotes salvos, fichas de CMV e
                biblioteca continuam protegidos neste dispositivo.
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-col gap-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-lg bg-accent text-accent-ink text-sm font-semibold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
              Recarregar aplicativo
            </button>
            <button
              type="button"
              onClick={this.handleClearDraftAndReload}
              className="w-full min-h-[44px] px-4 py-2 rounded-lg border border-hairline bg-elevated text-ink text-xs font-mono hover:border-strong transition-colors cursor-pointer"
            >
              Limpar rascunhos atuais e recarregar
            </button>
          </div>
        </div>
      </div>
    );
  }
}
