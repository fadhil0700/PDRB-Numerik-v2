import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface Props {
  featureName: string;
  children: ReactNode;
}
interface State {
  error: Error | null;
}

export class FeatureErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[${this.props.featureName}]`, error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="card p-6 border-red-500/30 space-y-2">
          <div className="flex items-center gap-2 text-[var(--neg)] font-bold text-sm">
            <AlertTriangle className="w-4 h-4" />
            Terjadi kendala pada modul {this.props.featureName}
          </div>
          <p className="text-xs text-[var(--ink-2)]">{this.state.error.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Muat ulang modul
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
