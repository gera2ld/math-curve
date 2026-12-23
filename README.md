# math-curve

[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/math-curve)](https://npmx.dev/package/math-curve)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/license/math-curve)](https://npmx.dev/package/math-curve)
[![Open on npmx.dev](https://npmx.dev/api/registry/badge/size/math-curve)](https://npmx.dev/package/math-curve)

Dependency-free curve rendering to SVG and Canvas.

## Usage

```ts
import { renderSvg } from "math-curve";

const state: CurveRenderState = {
  viewport: { xMin: -10, xMax: 10, yMin: -10, yMax: 10 },
  width: 800,
  height: 600,
  theme: { bg: "#fff", gridLine: "#eee", axis: "#999", label: "#666" },
  curveColors: ["#3b82f6"],
  curves,
  activeLine: -1,
  aliasValues: {},
  T: 0,
};

const svg = renderSvg(state);
```

Render to a canvas with `renderCanvas(ctx, dpr, state)`, or get a standalone
SVG document with `renderSvg(state)`, which needs no DOM and also works
on a server. `curveToPath(curve, state)` returns a path `d` string for a single
curve.

## Curves

Curves are consumed through the `Evaluable` interface, so any expression
engine can be plugged in:

```ts
interface Evaluable {
  evaluate(scope: Record<string, number>): number;
  variables(): string[];
}

type Curve =
  | {
      type: "standard";
      lineNo: number;
      expr: Evaluable;
      orientation: "y" | "x";
      condition?: Evaluable;
    }
  | {
      type: "parametric";
      lineNo: number;
      xExpr: Evaluable;
      yExpr: Evaluable;
      condition?: Evaluable;
    };
```
