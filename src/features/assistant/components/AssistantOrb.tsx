import { Component, lazy, Suspense, useState, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/shared/ui/cn";
import type { AgentState } from "@/features/assistant/components/orb/OrbCanvas";

export type { AgentState };

// three.js is large; it loads only when an orb is actually drawn.
const OrbCanvas = lazy(() => import("@/features/assistant/components/orb/OrbCanvas"));

/** Brand orange, deep then light. Decoration, so it keeps the brand hue in every theme. */
const TOKENS = ["--color-brand-400", "--color-brand-100"] as const;

/** The tokens are `oklch()`, which three.js cannot read; a 2D canvas turns them into RGB. */
function readColors(): [string, string] {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const styles = getComputedStyle(document.documentElement);
  const rgb = (token: string) => {
    if (!context) return "white";
    context.fillStyle = styles.getPropertyValue(token).trim();
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
    return `rgb(${red}, ${green}, ${blue})`;
  };
  return [rgb(TOKENS[0]), rgb(TOKENS[1])];
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const subscribeReducedMotion = (onChange: () => void) => {
  const query = window.matchMedia?.(REDUCED_MOTION);
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
};
const prefersReducedMotion = () => window.matchMedia?.(REDUCED_MOTION).matches ?? false;

const canDrawWebGL = () => typeof WebGL2RenderingContext !== "undefined";

/** If WebGL fails (blocked, lost for good), the still gradient takes its place. */
class OrbBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Shown while three.js loads, and instead of it where WebGL is missing. */
const stillOrb = (
  <div
    className="size-full"
    style={{
      background: `radial-gradient(circle at 35% 30%, var(${TOKENS[1]}), var(${TOKENS[0]}))`,
    }}
  />
);

type OrbProps = Omit<Props, "className"> & { still: boolean };

function WebGLOrb(props: OrbProps) {
  const [colors] = useState(readColors);
  return <OrbCanvas colors={colors} {...props} />;
}

type Props = {
  agentState: AgentState;
  /** Real 0–1 levels (live voice). Without them the orb animates from `agentState` alone. */
  getInputVolume?: () => number;
  getOutputVolume?: () => number;
  /** Sets the size, e.g. `size-44`. */
  className?: string;
};

/**
 * The assistant's "presence": an orb that idles, listens, thinks and talks.
 *
 * Purely decorative — every state it shows is also written out in words and
 * announced next to it, so it is hidden from assistive technology.
 */
export function AssistantOrb({ agentState, getInputVolume, getOutputVolume, className }: Props) {
  const still = useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
  return (
    <div
      aria-hidden
      data-testid="assistant-orb"
      data-state={agentState ?? "idle"}
      className={cn(
        "shrink-0 rounded-full border-2 border-border bg-muted p-1",
        className,
      )}
    >
      <div className="size-full overflow-hidden rounded-full bg-background">
        {canDrawWebGL() ? (
          <OrbBoundary fallback={stillOrb}>
            <Suspense fallback={stillOrb}>
              <WebGLOrb
                // A new canvas when the motion preference flips: the frame loop is set once.
                key={still ? "still" : "moving"}
                agentState={agentState}
                getInputVolume={getInputVolume}
                getOutputVolume={getOutputVolume}
                still={still}
              />
            </Suspense>
          </OrbBoundary>
        ) : (
          stillOrb
        )}
      </div>
    </div>
  );
}
