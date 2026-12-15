import type { ReactNode } from "react";
import {
  comparePair,
  type Edge,
  type Direction,
  type Precision,
  type Value,
} from "./compare";
import { useUI } from "./ui";
import "./comparison.css";

function Arrow({ edge }: { edge: NonNullable<Edge> }) {
  const { t } = useUI();
  return (
    <svg
      viewBox="0 0 12 12"
      width="11"
      height="11"
      role="img"
      aria-label={t(edge === "ahead" ? "edgeAhead" : "edgeBehind")}
    >
      <path
        fill="currentColor"
        d={edge === "ahead" ? "M6 2 12 10H0Z" : "M0 2H12L6 10Z"}
      />
    </svg>
  );
}

export function EdgeLegend() {
  const { t } = useUI();
  return (
    <div className="edgeKey">
      <span data-edge="ahead">
        <Arrow edge="ahead" />
        {t("edgeAhead")}
      </span>
      <span data-edge="behind">
        <Arrow edge="behind" />
        {t("edgeBehind")}
      </span>
    </div>
  );
}
export function EdgeValue({
  edge,
  children,
}: {
  edge: Edge;
  children: ReactNode;
}) {
  return (
    <b className="edgeValue" data-edge={edge}>
      {edge && <Arrow edge={edge} />}
      {children}
    </b>
  );
}

export function ComparisonRow({
  label,
  values,
  precision = 0,
  direction = "higher",
  notes,
  className = "",
}: {
  label: string;
  values: Value[];
  precision?: Precision;
  direction?: Direction;
  notes?: (string | undefined)[];
  className?: string;
}) {
  const { t } = useUI();
  const pair = comparePair(values, precision, direction);
  const peak = Math.max(
    precision === "%" ? 100 : 0,
    ...pair.map((p) => p.value ?? 0),
  );
  const showBars =
    peak > 0 &&
    pair.every((p) => p.value != null && p.value >= 0) &&
    direction !== "neutral";
  function side(i: number) {
    const { edge, value, text } = pair[i];
    return (
      <div className="metricSide" data-edge={edge}>
        <div>
          <EdgeValue edge={edge}>
            {notes?.[i] && value === null ? t("noAttempts") : text}
          </EdgeValue>
          {notes?.[i] && value != null && <small>{notes[i]}</small>}
        </div>
        {showBars && (
          <i aria-hidden="true">
            <i style={{ width: (100 * value!) / peak + "%" }} />
          </i>
        )}
      </div>
    );
  }
  return (
    <div
      data-notes={notes ? true : undefined}
      className={"metricPair " + className}
      role="group"
      aria-label={label}
    >
      {side(0)}
      <span>{label}</span>
      {side(1)}
    </div>
  );
}
