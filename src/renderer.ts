export interface Evaluable {
  evaluate(scope: Record<string, number>): number;
  variables(): string[];
}

export interface StandardCurve {
  type: "standard";
  lineNo: number;
  expr: Evaluable;
  orientation: "y" | "x";
  condition?: Evaluable;
}

export interface ParametricCurve {
  type: "parametric";
  lineNo: number;
  xExpr: Evaluable;
  yExpr: Evaluable;
  condition?: Evaluable;
}

export type Curve = StandardCurve | ParametricCurve;

export interface Viewport {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface ThemeColors {
  bg: string;
  gridLine: string;
  axis: string;
  label: string;
}

export interface CurveRenderState {
  viewport: Viewport;
  width: number;
  height: number;
  theme: ThemeColors;
  curveColors: string[];
  curves: Curve[];
  activeLine: number;
  aliasValues: Record<string, number>;
  T: number;
}

export interface GridLabel {
  text: string;
  x: number;
  y: number;
  align: "center" | "right";
  baseline: "top" | "middle";
}

export interface GridOutput {
  grid: string;
  axis: string;
  labels: GridLabel[];
}

import { Path } from "./path";

export function worldToPixel(
  wx: number,
  wy: number,
  viewport: Viewport,
  width: number,
  height: number,
): [number, number] {
  const px = ((wx - viewport.xMin) / (viewport.xMax - viewport.xMin)) * width;
  const py = height - ((wy - viewport.yMin) / (viewport.yMax - viewport.yMin)) * height;
  return [px, py];
}

export function pixelToWorld(
  px: number,
  py: number,
  viewport: Viewport,
  width: number,
  height: number,
): [number, number] {
  const wx = viewport.xMin + (px / width) * (viewport.xMax - viewport.xMin);
  const wy = viewport.yMin + ((height - py) / height) * (viewport.yMax - viewport.yMin);
  return [wx, wy];
}

export function niceStep(range: number) {
  const rough = range / 8;
  const mag = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / mag;
  let step: number;
  if (norm < 1.5) step = 1;
  else if (norm < 3.5) step = 2;
  else if (norm < 7.5) step = 5;
  else step = 10;
  return step * mag;
}

export function formatLabel(val: number): string {
  if (Math.abs(val) >= 1e4 || (Math.abs(val) < 0.01 && val !== 0)) {
    return val.toExponential(1);
  }
  return String(parseFloat(val.toPrecision(6)));
}

export function curveToPath(curve: Curve, state: CurveRenderState): string {
  const { viewport, width: w, height: h, aliasValues, T } = state;
  const path = new Path();
  const scopeBase = { ...aliasValues, PI: Math.PI, E: Math.E };

  if (curve.type === "parametric") {
    const { xExpr, yExpr, condition } = curve;
    const steps = 500;
    let started = false;
    let lastPx = NaN;
    let lastPy = NaN;

    for (let si = 0; si <= steps; si++) {
      const t = si / steps;
      let wx: number, wy: number;
      try {
        wx = xExpr.evaluate({ t, T, ...scopeBase });
        wy = yExpr.evaluate({ t, T, ...scopeBase });
      } catch {
        started = false;
        lastPx = NaN;
        lastPy = NaN;
        continue;
      }

      if (!isFinite(wx) || !isFinite(wy)) {
        started = false;
        lastPx = NaN;
        lastPy = NaN;
        continue;
      }

      if (condition) {
        try {
          if (!condition.evaluate({ x: wx, y: wy, t, T, ...scopeBase })) {
            started = false;
            lastPx = NaN;
            lastPy = NaN;
            continue;
          }
        } catch {
          started = false;
          lastPx = NaN;
          lastPy = NaN;
          continue;
        }
      }

      const [px, py] = worldToPixel(wx, wy, viewport, w, h);

      if (px < -w || px > 2 * w || py < -h || py > 2 * h) {
        started = false;
        lastPx = NaN;
        lastPy = NaN;
        continue;
      }

      if (!started || Math.hypot(px - lastPx, py - lastPy) > Math.max(w, h)) {
        path.moveTo(px, py);
      } else {
        path.lineTo(px, py);
      }
      started = true;
      lastPx = px;
      lastPy = py;
    }
  } else {
    const { expr, orientation, condition } = curve;
    let started = false;
    let lastPx = NaN;
    let lastPy = NaN;

    if (orientation === "y") {
      for (let px = 0; px < w; px++) {
        const [wx] = pixelToWorld(px, 0, viewport, w, h);
        let wy: number;
        try {
          wy = expr.evaluate({ x: wx, T, ...scopeBase });
        } catch {
          started = false;
          lastPy = NaN;
          continue;
        }

        if (!isFinite(wy)) {
          started = false;
          lastPy = NaN;
          continue;
        }

        if (condition) {
          try {
            if (!condition.evaluate({ x: wx, y: wy, T, ...scopeBase })) {
              started = false;
              lastPy = NaN;
              continue;
            }
          } catch {
            started = false;
            lastPy = NaN;
            continue;
          }
        }

        const [, py] = worldToPixel(wx, wy, viewport, w, h);

        if (py < -h || py > 2 * h) {
          started = false;
          lastPy = NaN;
          continue;
        }

        if (!started || Math.abs(py - lastPy) > h) {
          path.moveTo(px, py);
        } else {
          path.lineTo(px, py);
        }
        started = true;
        lastPy = py;
      }
    } else {
      for (let py = 0; py < h; py++) {
        const [, wy] = pixelToWorld(0, py, viewport, w, h);
        let wx: number;
        try {
          wx = expr.evaluate({ y: wy, T, ...scopeBase });
        } catch {
          started = false;
          lastPx = NaN;
          continue;
        }

        if (!isFinite(wx)) {
          started = false;
          lastPx = NaN;
          continue;
        }

        if (condition) {
          try {
            if (!condition.evaluate({ x: wx, y: wy, T, ...scopeBase })) {
              started = false;
              lastPx = NaN;
              continue;
            }
          } catch {
            started = false;
            lastPx = NaN;
            continue;
          }
        }

        const [px] = worldToPixel(wx, 0, viewport, w, h);

        if (px < -w || px > 2 * w) {
          started = false;
          lastPx = NaN;
          continue;
        }

        if (!started || Math.abs(px - lastPx) > w) {
          path.moveTo(px, py);
        } else {
          path.lineTo(px, py);
        }
        started = true;
        lastPx = px;
      }
    }
  }

  return path.toString();
}

export function gridToPath(state: CurveRenderState): GridOutput {
  const { viewport: v, width: w, height: h } = state;

  const xRange = v.xMax - v.xMin;
  const yRange = v.yMax - v.yMin;
  const step = niceStep(Math.max(xRange, yRange));

  const grid = new Path();
  const axis = new Path();

  const xStart = Math.ceil(v.xMin / step) * step;
  const yStart = Math.ceil(v.yMin / step) * step;

  for (let x = xStart; x <= v.xMax; x += step) {
    const [px] = worldToPixel(x, 0, v, w, h);
    grid.moveTo(px, 0);
    grid.lineTo(px, h);
  }
  for (let y = yStart; y <= v.yMax; y += step) {
    const [, py] = worldToPixel(0, y, v, w, h);
    grid.moveTo(0, py);
    grid.lineTo(w, py);
  }

  const [ax, ay] = worldToPixel(0, 0, v, w, h);
  if (ax >= 0 && ax <= w) {
    axis.moveTo(ax, 0);
    axis.lineTo(ax, h);
  }
  if (ay >= 0 && ay <= h) {
    axis.moveTo(0, ay);
    axis.lineTo(w, ay);
  }

  const labels: GridLabel[] = [];
  for (let x = xStart; x <= v.xMax; x += step) {
    if (Math.abs(x) < step * 0.01) continue;
    const [px] = worldToPixel(x, 0, v, w, h);
    const labelY = Math.min(Math.max(ay + 4, 4), h - 14);
    labels.push({ text: formatLabel(x), x: px, y: labelY, align: "center", baseline: "top" });
  }
  for (let y = yStart; y <= v.yMax; y += step) {
    if (Math.abs(y) < step * 0.01) continue;
    const [, py] = worldToPixel(0, y, v, w, h);
    const labelX = Math.max(Math.min(ax - 4, w - 4), 30);
    labels.push({ text: formatLabel(y), x: labelX, y: py, align: "right", baseline: "middle" });
  }

  return { grid: grid.toString(), axis: axis.toString(), labels };
}

export function renderCanvas(
  ctx: CanvasRenderingContext2D,
  dpr: number,
  state: CurveRenderState,
): void {
  const { width: w, height: h, theme, curveColors, curves, activeLine } = state;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, w, h);

  const { grid, axis, labels } = gridToPath(state);

  if (grid) {
    ctx.strokeStyle = theme.gridLine;
    ctx.lineWidth = 1;
    ctx.stroke(new Path2D(grid));
  }

  if (axis) {
    ctx.strokeStyle = theme.axis;
    ctx.lineWidth = 1.5;
    ctx.stroke(new Path2D(axis));
  }

  ctx.font = "11px monospace";
  for (const label of labels) {
    ctx.fillStyle = theme.label;
    ctx.textAlign = label.align;
    ctx.textBaseline = label.baseline;
    ctx.fillText(label.text, label.x, label.y);
  }

  for (let ci = 0; ci < curves.length; ci++) {
    const curve = curves[ci]!;
    const color = curveColors[ci % curveColors.length]!;
    const isActive = curve.lineNo === activeLine;
    const d = curveToPath(curve, state);
    if (!d) continue;
    ctx.strokeStyle = color;
    ctx.lineWidth = isActive ? 3 : 1.5;
    ctx.stroke(new Path2D(d));
  }
}

function escapeText(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

function svgAnchor(align: "center" | "right"): string {
  return align === "center" ? "middle" : "end";
}

function svgBaseline(baseline: "top" | "middle"): string {
  return baseline === "top" ? "text-before-edge" : "middle";
}

/** Render a standalone SVG document. Needs no DOM, so it also works on a server. */
export function renderSvg(state: CurveRenderState): string {
  const { width: w, height: h, theme, curveColors, curves, activeLine } = state;
  const { grid, axis, labels } = gridToPath(state);

  const parts: string[] = [];
  parts.push(`<rect width="${w}" height="${h}" fill="${theme.bg}"/>`);
  if (grid) {
    parts.push(`<path d="${grid}" fill="none" stroke="${theme.gridLine}" stroke-width="1"/>`);
  }
  if (axis) {
    parts.push(`<path d="${axis}" fill="none" stroke="${theme.axis}" stroke-width="1.5"/>`);
  }
  for (const label of labels) {
    parts.push(
      `<text x="${label.x}" y="${label.y}" fill="${theme.label}" font-family="monospace" font-size="11" text-anchor="${svgAnchor(label.align)}" dominant-baseline="${svgBaseline(label.baseline)}">${escapeText(label.text)}</text>`,
    );
  }
  for (let ci = 0; ci < curves.length; ci++) {
    const curve = curves[ci]!;
    const color = curveColors[ci % curveColors.length]!;
    const isActive = curve.lineNo === activeLine;
    const d = curveToPath(curve, state);
    if (!d) continue;
    const width = isActive ? 3 : 1.5;
    parts.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${parts.join("")}</svg>`;
}
