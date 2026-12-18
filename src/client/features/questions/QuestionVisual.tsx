import type { QuestionVisual as QuestionVisualData, SpatialSymbol } from "../../../shared/types.js";

export interface QuestionVisualProps {
  visual: QuestionVisualData;
}

export function QuestionVisual({ visual }: QuestionVisualProps) {
  if (visual.kind === "rotation") {
    return (
      <div className="spatial-visual spatial-visual--rotation">
        <div className="rotation-frame">
          <div className="rotation-target" style={{ transform: `rotate(${visual.degrees}deg)` }}>
            <SpatialGlyph symbol={visual.symbol} />
          </div>
        </div>
        <span className="visual-caption">Rotate {visual.degrees}° clockwise</span>
      </div>
    );
  }

  return (
    <div className="spatial-visual spatial-visual--matrix">
      <div className="matrix-grid" role="img" aria-label="Pattern grid with one missing cell">
        {visual.grid.flatMap((row, rowIndex) =>
          row.map((symbol, columnIndex) => (
            <div
              className={`matrix-cell${symbol === null ? " is-missing" : ""}`}
              key={`${rowIndex}-${columnIndex}`}
            >
              {symbol ? <SpatialGlyph symbol={symbol} /> : <span aria-label="Missing cell">?</span>}
            </div>
          )),
        )}
      </div>
    </div>
  );
}

function SpatialGlyph({ symbol }: { symbol: SpatialSymbol }) {
  const sharedProps = {
    viewBox: "0 0 48 48",
    width: 38,
    height: 38,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 3,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (symbol) {
    case "circle":
      return (
        <svg {...sharedProps}>
          <circle cx="24" cy="24" r="15" />
        </svg>
      );
    case "dot":
      return (
        <svg {...sharedProps}>
          <circle cx="24" cy="24" r="6" fill="currentColor" stroke="none" />
        </svg>
      );
    case "square":
      return (
        <svg {...sharedProps}>
          <rect x="9" y="9" width="30" height="30" />
        </svg>
      );
    case "triangle":
      return (
        <svg {...sharedProps}>
          <path d="M24 8 40 38H8Z" />
        </svg>
      );
    case "diamond":
      return (
        <svg {...sharedProps}>
          <path d="M24 7 41 24 24 41 7 24Z" />
        </svg>
      );
    case "arrowUp":
      return (
        <svg {...sharedProps}>
          <path d="M24 39V9M11 22l13-13 13 13" />
        </svg>
      );
    case "arrowRight":
      return (
        <svg {...sharedProps}>
          <path d="M9 24h30M26 11l13 13-13 13" />
        </svg>
      );
    case "arrowDown":
      return (
        <svg {...sharedProps}>
          <path d="M24 9v30M11 26l13 13 13-13" />
        </svg>
      );
    case "arrowLeft":
      return (
        <svg {...sharedProps}>
          <path d="M39 24H9M22 11 9 24l13 13" />
        </svg>
      );
    case "cross":
      return (
        <svg {...sharedProps}>
          <path d="m12 12 24 24M36 12 12 36" />
        </svg>
      );
    case "lineUp":
      return (
        <svg {...sharedProps}>
          <path d="M24 39V9" />
        </svg>
      );
    case "lineRight":
      return (
        <svg {...sharedProps}>
          <path d="M9 24h30" />
        </svg>
      );
    case "lineDown":
      return (
        <svg {...sharedProps}>
          <path d="M24 9v30" />
        </svg>
      );
    case "lineLeft":
      return (
        <svg {...sharedProps}>
          <path d="M39 24H9" />
        </svg>
      );
    case "star":
      return (
        <svg {...sharedProps}>
          <path d="m24 7 5.1 10.3 11.4 1.7-8.2 8 1.9 11.3L24 32.8 13.8 38.3l1.9-11.3-8.2-8 11.4-1.7Z" />
        </svg>
      );
  }
}
