import { normalizeTaxonomyPaths } from "../normalizeTaxonomyPaths";

describe("normalizeTaxonomyPaths", () => {
  it("returns nested paths unchanged", () => {
    expect(normalizeTaxonomyPaths([["真核生物", "人类"]])).toEqual([["真核生物", "人类"]]);
  });

  it("wraps flat string entries into a single hierarchical path", () => {
    expect(normalizeTaxonomyPaths(["真核生物", "人类"])).toEqual([["真核生物", "人类"]]);
  });

  it("wraps a single flat string entry", () => {
    expect(normalizeTaxonomyPaths(["古菌"])).toEqual([["古菌"]]);
  });

  it("handles mixed valid and invalid entries", () => {
    expect(normalizeTaxonomyPaths([["古菌"], "细菌", null, "", ["", "真核生物"]])).toEqual([
      ["古菌"],
      ["细菌"],
      ["真核生物"],
    ]);
  });

  it("returns empty array for invalid input", () => {
    expect(normalizeTaxonomyPaths(null)).toEqual([]);
    expect(normalizeTaxonomyPaths({})).toEqual([]);
  });
});
