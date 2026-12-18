"use client";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  /** A new value (e.g. another model URL) clears the error and tries again */
  resetKey?: string | null;
  onError?: (error: Error) => void;
  /** Called before "Try again" remounts the 3D view, e.g. to drop a failed download from the cache */
  onRetry?: () => void;
  /** Small text only, for the part preview */
  compact?: boolean;
};
type State = { error: Error | null; key: string | null | undefined };

export function isWebGLError(e: Error) {
  return /webgl|context could not be created|creating webgl/i.test(e.message);
}

/** Keeps a 3D failure (no WebGL in this browser, a model file that can't be read) inside the viewer instead of taking down the whole page */
export class ViewerBoundary extends Component<Props, State> {
  state: State = { error: null, key: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }

  componentDidCatch(error: Error) {
    console.error("3D view failed:", error);
    this.props.onError?.(error);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const noGL = isWebGLError(error);
    if (this.props.compact) {
      return <div className="flex h-full items-center justify-center p-3 text-center text-xs text-neutral-400">{noGL ? "3D preview is not available in this browser" : "Preview could not be shown"}</div>;
    }
    return (
      <div className="absolute inset-0 z-20 flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl bg-neutral-950/85 p-5 text-center text-sm text-neutral-300 shadow-xl ring-1 ring-white/10 backdrop-blur">
          <AlertTriangle className="mx-auto h-6 w-6 text-amber-400" strokeWidth={1.75} aria-hidden />
          {noGL ? (
            <>
              <h3 className="mt-2 font-semibold text-white">The 3D view can&apos;t start in this browser</h3>
              <p className="mt-1">
                The browser did not allow WebGL, which the 3D view needs. Turn on graphics (hardware) acceleration in the
                browser settings or try another browser, then reload.
              </p>
              <button className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-neutral-950 hover:bg-neutral-200" onClick={() => window.location.reload()}>
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> Reload
              </button>
            </>
          ) : (
            <>
              <h3 className="mt-2 font-semibold text-white">This model could not be opened</h3>
              <p className="mt-1">Try again. If it keeps failing, pick another version in the timeline or upload the model again.</p>
              <p className="mt-2 line-clamp-2 break-all font-mono text-[11px] text-neutral-500" title={error.message}>{error.message}</p>
              <button className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-neutral-950 hover:bg-neutral-200"
                onClick={() => { this.props.onRetry?.(); this.setState({ error: null }); }}>
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> Try again
              </button>
            </>
          )}
        </div>
      </div>
    );
  }
}
