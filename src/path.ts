function pt(x: number): string {
  return Number.isInteger(x) ? String(x) : String(Math.round(x * 1e6) / 1e6);
}

export class Path {
  private parts: string[] = [];

  moveTo(x: number, y: number): this {
    this.parts.push(`M${pt(x)},${pt(y)}`);
    return this;
  }

  lineTo(x: number, y: number): this {
    this.parts.push(`L${pt(x)},${pt(y)}`);
    return this;
  }

  closePath(): this {
    this.parts.push('Z');
    return this;
  }

  toString(): string {
    return this.parts.join('');
  }
}
