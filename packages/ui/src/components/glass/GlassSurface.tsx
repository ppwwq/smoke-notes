import { Component, lazy, Suspense, type ReactNode } from "react";
import { useGlass } from "./GlassContext";

export type GlassSurfaceKind =
  | "toolbar"
  | "dialog"
  | "nav"
  | "dock"
  | "pill"
  | "window"
  | "search";

// Only the web glass theme downloads Liqui, and only apple-glass-clear loads WebGL2.
const Optics = lazy(() => import("./LiquiSurface"));
const ClearGlass = lazy(() => import("./WebGLGlassSurface"));

class OpticalFallback extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function GlassSurface({
  kind = "toolbar",
}: {
  kind?: GlassSurfaceKind;
}) {
  const { enabled, clearGlass, reduced } = useGlass();
  if (reduced) return null;
  if (clearGlass) {
    return (
      <OpticalFallback>
        <Suspense fallback={null}>
          <ClearGlass kind={kind} />
        </Suspense>
      </OpticalFallback>
    );
  }
  if (!enabled || (kind !== "toolbar" && kind !== "dialog" && kind !== "nav")) {
    return null;
  }
  return (
    <OpticalFallback>
      <Suspense fallback={null}>
        <Optics kind={kind} />
      </Suspense>
    </OpticalFallback>
  );
}
