import { describe, expect, it } from "vitest";
import { shannonEntropy, simpsonConcentration } from "./diversity";

describe("diversity metrics", () => {
  it("returns zero for empty input", () => {
    expect(shannonEntropy([])).toBe(0);
    expect(simpsonConcentration([])).toBe(0);
  });

  it("returns zero entropy and full concentration for one category", () => {
    expect(shannonEntropy([12])).toBe(0);
    expect(simpsonConcentration([12])).toBe(1);
  });

  it("recognizes a uniform distribution", () => {
    expect(shannonEntropy([1, 1])).toBeCloseTo(Math.log(2));
    expect(simpsonConcentration([1, 1])).toBeCloseTo(0.5);
  });

  it("ignores invalid and non-positive weights", () => {
    expect(shannonEntropy([2, -1, Number.NaN, 2])).toBeCloseTo(Math.log(2));
  });

  it("handles huge finite weights without overflowing", () => {
    expect(shannonEntropy([Number.MAX_VALUE, Number.MAX_VALUE])).toBeCloseTo(Math.log(2));
    expect(simpsonConcentration([Number.MAX_VALUE, Number.MAX_VALUE])).toBeCloseTo(0.5);
  });
});
