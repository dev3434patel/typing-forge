import { memo } from "react";
import {
  SIGNAL_RUN_GATES_PER_STAGE,
  SIGNAL_RUN_OBSTACLE_GATES,
  SIGNAL_RUN_STAGES,
  isSignalObstacleGate,
  type SignalSpeedTier,
} from "@/lib/typing-game";

export interface SignalSceneProps {
  gate: number;
  totalGates: number;
  cleanStreak?: number;
  speedTier?: SignalSpeedTier;
  obstacleGates?: readonly number[];
  reducedMotion?: boolean;
  ready?: boolean;
  hasError?: boolean;
  pulseActive?: boolean;
}

const RELAY_NODES = [
  { x: 64, y: 142 },
  { x: 178, y: 116 },
  { x: 292, y: 132 },
  { x: 408, y: 98 },
  { x: 534, y: 82 },
  { x: 656, y: 58 },
] as const;

const ROUTE_PATH =
  "M 64 142 L 178 116 L 292 132 L 408 98 L 534 82 L 656 58";

/**
 * Vector Instrument relay horizon (`signal-run` · Carrier Teal `#4AF2EA`).
 * Kept `aria-hidden="true"` so accessible game state lives strictly in DOM controls.
 */
export const SignalScene = memo(function SignalScene({
  gate,
  totalGates,
  cleanStreak = 0,
  speedTier = 0,
  obstacleGates = SIGNAL_RUN_OBSTACLE_GATES,
  reducedMotion = false,
  ready = false,
  hasError = false,
  pulseActive = false,
}: SignalSceneProps) {
  const stage = Math.min(2, Math.floor(gate / SIGNAL_RUN_GATES_PER_STAGE));
  const stageProgress =
    gate >= totalGates ? SIGNAL_RUN_GATES_PER_STAGE : gate % SIGNAL_RUN_GATES_PER_STAGE;
  const activeNodeIndex = Math.min(RELAY_NODES.length - 1, stageProgress);
  const travellerNode =
    stageProgress === 0
      ? RELAY_NODES[0]
      : RELAY_NODES[Math.min(RELAY_NODES.length - 1, stageProgress - 1)];

  const farParallaxPx = reducedMotion ? 0 : -(gate * 3.5);
  const nearParallaxPx = reducedMotion ? 0 : -(gate * 7.5);
  const currentObstacle =
    gate < totalGates && isSignalObstacleGate(gate, obstacleGates);

  return (
    <div
      className="signal-scene"
      data-stage={stage}
      data-ready={ready ? "true" : undefined}
      data-error={hasError ? "true" : undefined}
      data-pulse={pulseActive && !reducedMotion ? "true" : undefined}
      aria-hidden="true"
    >
      <div className="signal-scene-caption">
        <span>
          STAGE {String(stage + 1).padStart(2, "0")} ·{" "}
          {SIGNAL_RUN_STAGES[stage].name}
          {currentObstacle ? ` · ▲ RELAY OBSTACLE T${speedTier + 1}` : ""}
        </span>
        <span>
          {stageProgress} / 6 BEACONS · CLEAN ×{cleanStreak}
        </span>
      </div>

      <svg viewBox="0 0 720 184" fill="none" className="signal-landscape">
        {/* Calibrated vector elevation & range grid */}
        <g className="signal-grid-lines">
          <line x1="0" y1="48" x2="720" y2="48" />
          <line x1="0" y1="96" x2="720" y2="96" />
          <line x1="0" y1="144" x2="720" y2="144" />
          <line x1="144" y1="28" x2="144" y2="176" />
          <line x1="288" y1="28" x2="288" y2="176" />
          <line x1="432" y1="28" x2="432" y2="176" />
          <line x1="576" y1="28" x2="576" y2="176" />
        </g>

        {/* Far parallax contour stratum (vector polyline only, zero gradient fill) */}
        <g
          className="signal-strata-far"
          style={
            reducedMotion
              ? undefined
              : { transform: `translateX(${farParallaxPx}px)` }
          }
        >
          <polyline points="-40,156 56,120 148,138 252,92 362,126 476,84 590,114 704,76 820,118" />
        </g>

        {/* Near parallax contour stratum */}
        <g
          className="signal-strata-near"
          style={
            reducedMotion
              ? undefined
              : { transform: `translateX(${nearParallaxPx}px)` }
          }
        >
          <polyline points="-60,174 72,146 186,164 310,128 432,156 566,118 692,148 840,122" />
          <line x1="-60" y1="176" x2="840" y2="176" className="signal-horizon-base" />
        </g>

        {/* Relay carrier route: unlit dashed baseline + lit active vector segment */}
        <path d={ROUTE_PATH} className="signal-route" />
        <path
          d={ROUTE_PATH}
          pathLength="1"
          strokeDasharray={`${stageProgress / SIGNAL_RUN_GATES_PER_STAGE} 1`}
          className="signal-route-lit"
        />

        {/* 6 stage relay pylons & obstacle markers */}
        {RELAY_NODES.map((point, index) => {
          const absoluteGate = stage * SIGNAL_RUN_GATES_PER_STAGE + index;
          const isLit = index < stageProgress;
          const isCurrent = gate < totalGates && index === activeNodeIndex;
          const isObstacle = isSignalObstacleGate(absoluteGate, obstacleGates);

          return (
            <g
              key={index}
              className={[
                "signal-beacon",
                isLit ? "is-lit" : "",
                isCurrent ? "is-current" : "",
                isObstacle ? "is-obstacle" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              {isObstacle ? (
                <>
                  {/* Twin-mast obstacle relay pylon + geometric chevron */}
                  <path
                    d={`M${point.x - 5} ${point.y - 8}V${point.y - 24} M${point.x + 5} ${point.y - 8}V${point.y - 24} M${point.x - 7} ${point.y - 18}H${point.x + 7}`}
                    className="signal-pylon-mast"
                  />
                  <polygon
                    points={`${point.x},${point.y - 31} ${point.x + 5},${point.y - 24} ${point.x - 5},${point.y - 24}`}
                    className="signal-obstacle-glyph"
                  />
                </>
              ) : (
                <path
                  d={`M${point.x} ${point.y - 8}V${point.y - 21} M${point.x - 5} ${point.y - 16}L${point.x} ${point.y - 21}L${point.x + 5} ${point.y - 16}`}
                  className="signal-pylon-mast"
                />
              )}

              <rect
                x={point.x - 9}
                y={point.y - 9}
                width="18"
                height="18"
                transform={`rotate(45 ${point.x} ${point.y})`}
                className="signal-node-frame"
              />
              <circle cx={point.x} cy={point.y} r="3" className="signal-node-core" />

              {/* 4-corner outer reticle brackets on the active target gate */}
              {isCurrent && (
                <path
                  d={`M${point.x - 16} ${point.y - 10}V${point.y - 16}H${point.x - 10} M${point.x + 10} ${point.y - 16}H${point.x + 16}V${point.y - 10} M${point.x - 16} ${point.y + 10}V${point.y + 16}H${point.x - 10} M${point.x + 10} ${point.y + 16}H${point.x + 16}V${point.y + 10}`}
                  className="signal-node-reticle"
                />
              )}
            </g>
          );
        })}

        {/* Carrier vector dart positioned at last opened relay (or gate 01 origin) */}
        <g
          className="signal-traveller"
          style={{
            transform: `translate(${travellerNode.x}px, ${travellerNode.y - 28}px)`,
          }}
        >
          <polygon points="0,-9 10,7 0,3 -10,7" className="signal-craft" />
          <polyline points="-4,10 0,16 4,10" className="signal-craft-tail" />
        </g>
      </svg>
    </div>
  );
});
