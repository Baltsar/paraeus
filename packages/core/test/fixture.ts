/**
 * JSON modules are arrays of unknown length to `noUncheckedIndexedAccess`, so
 * tests read fixtures through this instead of scattering non-null assertions.
 */
export const fixtureItem = <T>(items: readonly T[], index: number): T => {
  const item = items[index];
  if (item === undefined) {
    throw new Error(`Missing fixture item at index ${index}`);
  }
  return item;
};
