import { describe, it, expect } from "vitest";
import type { Curve, Evaluable } from "./index";
import {
  Path,
  worldToPixel,
  pixelToWorld,
  niceStep,
  formatLabel,
  curveToPath,
  gridToPath,
  renderSvg,
  type CurveRenderState,
} from "./index";

type Fn = (scope: Record<string, number>) => number | boolean;

function evaluable(fn: Fn): Evaluable {
  return { evaluate: (scope) => Number(fn(scope)), variables: () => [] };
}

function state(overrides: Partial<CurveRenderState> = {}): CurveRenderState {
  return {
    viewport: { xMin: -10, xMax: 10, yMin: -10, yMax: 10 },
    width: 800,
    height: 600,
    theme: { bg: "#fff", gridLine: "#eee", axis: "#999", label: "#666" },
    curveColors: ["#3b82f6"],
    curves: [],
    activeLine: -1,
    aliasValues: {},
    T: 0,
    ...overrides,
  };
}

function standardCurve(expr: Fn, orientation: "y" | "x" = "y", condition?: Fn): Curve {
  return {
    type: "standard",
    lineNo: 1,
    expr: evaluable(expr),
    orientation,
    ...(condition ? { condition: evaluable(condition) } : {}),
  };
}

function paramCurve(xExpr: Fn, yExpr: Fn, condition?: Fn): Curve {
  return {
    type: "parametric",
    lineNo: 1,
    xExpr: evaluable(xExpr),
    yExpr: evaluable(yExpr),
    ...(condition ? { condition: evaluable(condition) } : {}),
  };
}

describe("Path", () => {
  it("builds an svg path d string", () => {
    const p = new Path();
    p.moveTo(10, 20);
    p.lineTo(30, 40);
    p.moveTo(50, 60);
    p.lineTo(70, 80);
    expect(p.toString()).toBe("M10,20L30,40M50,60L70,80");
  });

  it("rounds fractional coordinates", () => {
    const p = new Path();
    p.moveTo(1 / 3, 2 / 3);
    expect(p.toString()).toBe("M0.333333,0.666667");
  });
});

describe("coordinate transforms", () => {
  const vp = { xMin: -10, xMax: 10, yMin: -10, yMax: 10 };

  it("maps world origin to pixel center", () => {
    expect(worldToPixel(0, 0, vp, 800, 600)).toEqual([400, 300]);
  });

  it("round-trips world <-> pixel", () => {
    const [px, py] = worldToPixel(3, -4, vp, 800, 600);
    const [wx, wy] = pixelToWorld(px, py, vp, 800, 600);
    expect(wx).toBeCloseTo(3);
    expect(wy).toBeCloseTo(-4);
  });
});

describe("grid math", () => {
  it("computes nice steps", () => {
    expect(niceStep(20)).toBe(2);
    expect(niceStep(100)).toBe(10);
  });

  it("formats labels", () => {
    expect(formatLabel(0)).toBe("0");
    expect(formatLabel(1.5)).toBe("1.5");
    expect(formatLabel(0.005)).toBe("5.0e-3");
  });
});

describe("curveToPath", () => {
  it("renders a y-oriented line as a single subpath", () => {
    const d = curveToPath(
      standardCurve(({ x }) => x!),
      state(),
    );
    expect(d).toMatch(/^M/);
    expect(d).toContain("L");
    expect(d.match(/M/g)!.length).toBe(1);
  });

  it("renders a vertical curve (x = 3)", () => {
    const d = curveToPath(
      standardCurve(() => 3, "x"),
      state(),
    );
    const points = d.match(/[ML]([\d.]+),([\d.]+)/g)!;
    const xs = new Set(points.map((p) => p.match(/([\d.]+),/)![1]));
    expect(xs.size).toBe(1);
    const x = worldToPixel(3, 0, state().viewport, 800, 600)[0];
    expect(Number(xs.values().next().value)).toBeCloseTo(x);
  });

  it("splits segments when the condition toggles", () => {
    const d = curveToPath(
      standardCurve(
        ({ x }) => x!,
        "y",
        ({ x }) => Math.sin(x!) > 0,
      ),
      state(),
    );
    const subpaths = d.split("M").filter(Boolean);
    expect(subpaths.length).toBeGreaterThan(1);
  });

  it("renders a parametric ellipse with two subpaths or a closed shape", () => {
    const d = curveToPath(
      paramCurve(
        ({ t }) => Math.cos(2 * Math.PI * t!),
        ({ t }) => Math.sin(2 * Math.PI * t!),
      ),
      state(),
    );
    expect(d).toMatch(/^M/);
    expect(d).toContain("L");
  });

  it("respects the T animation variable", () => {
    const s = state({ T: 0.5 });
    const d = curveToPath(
      paramCurve(
        ({ t, T }) => Math.cos(2 * Math.PI * t! + T!),
        ({ t }) => Math.sin(2 * Math.PI * t!),
      ),
      s,
    );
    expect(d).toMatch(/^M/);
  });

  it("handles non-finite values without breaking the output", () => {
    const d = curveToPath(
      standardCurve(({ x }) => 1 / x!),
      state(),
    );
    expect(d.startsWith("M")).toBe(true);
    expect(d).not.toContain("NaN");
  });
});

describe("gridToPath", () => {
  it("returns grid, axis, and labels", () => {
    const { grid, axis, labels } = gridToPath(state());
    expect(grid).toMatch(/^M/);
    expect(axis).toMatch(/^M/);
    expect(labels.length).toBeGreaterThan(0);
  });

  it("skips the zero label", () => {
    const { labels } = gridToPath(state());
    expect(labels.some((l) => l.text === "0")).toBe(false);
  });
});

describe("renderSvg", () => {
  const st = state({ curves: [standardCurve(({ x }) => Math.sin(x!))], activeLine: 1 });

  it("renders a standalone document", () => {
    const svg = renderSvg(st);
    expect(svg).toMatch(
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="800" height="600" viewBox="0 0 800 600"><rect /,
    );
    expect(svg).toMatch(/<\/svg>$/);
    expect(svg).toContain(
      `<path d="${curveToPath(st.curves[0]!, st)}" fill="none" stroke="#3b82f6"`,
    );
  });
});
