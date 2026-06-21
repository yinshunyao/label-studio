export type TaxonomyPath = string[];

/**
 * Taxonomy results must be an array of paths (string[][]).
 * Pre-annotations and legacy imports sometimes provide flat strings instead,
 * which breaks rendering because strings are iterated character-by-character.
 */
export function normalizeTaxonomyPaths(taxonomy: unknown): TaxonomyPath[] {
  if (!Array.isArray(taxonomy) || taxonomy.length === 0) return [];

  const allStrings = taxonomy.every((item) => typeof item === "string" && item.length > 0);

  // Common mistake: hierarchical path emitted as flat strings, e.g. ["真核生物", "人类"]
  // instead of [["真核生物", "人类"]].
  if (allStrings) {
    return [taxonomy as string[]];
  }

  return taxonomy
    .map((path): TaxonomyPath => {
      if (Array.isArray(path)) {
        return path.filter((item): item is string => typeof item === "string" && item.length > 0);
      }

      if (typeof path === "string" && path.length > 0) {
        return [path];
      }

      return [];
    })
    .filter((path) => path.length > 0);
}
