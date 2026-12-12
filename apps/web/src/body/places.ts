// Shared facts about the body for every view that draws it: the order regions
// are read in, which places sit on the back, and how the two columns fill up.
// Pure data and functions, so the flat figure, the 3D model and the overview
// counts all answer the same way.

const PLACES = [
  "head",
  "neck",
  "chest",
  "spine-thoracic",
  "arm-left",
  "arm-right",
  "abdomen",
  "pelvis",
  "spine-lumbar",
  "hip-left",
  "hip-right",
  "leg-left",
  "leg-right",
] as const;

export type Place = (typeof PLACES)[number];

/** What a record can name: a place, or a limb without saying which side. */
export type Region = Place | "arm" | "hip" | "leg";

export type Column = "left" | "right";

// Head to feet. A pair lists the person's right side first so a figure seen
// from the front reads left to right, and the whole limb sits between its two
// sides so it can carry them both. A record and not a list, so that a region
// left out is a type error; its keys keep the order they are written in.
const ORDER: Record<Region, true> = {
  head: true,
  neck: true,
  chest: true,
  "spine-thoracic": true,
  "arm-right": true,
  arm: true,
  "arm-left": true,
  abdomen: true,
  pelvis: true,
  "spine-lumbar": true,
  "hip-right": true,
  hip: true,
  "hip-left": true,
  "leg-right": true,
  leg: true,
  "leg-left": true,
};

export const REGION_ORDER: readonly string[] = Object.keys(ORDER);

const REGION_SET: ReadonlySet<string> = new Set(REGION_ORDER);

const BACK_PLACES: ReadonlySet<string> = new Set(["spine-thoracic", "spine-lumbar"]);

// Which places a limb named without a side covers. A map, because an object
// would answer for inherited names such as "toString" as well.
const SIDES: ReadonlyMap<string, readonly Place[]> = new Map([
  ["arm", ["arm-left", "arm-right"]],
  ["hip", ["hip-left", "hip-right"]],
  ["leg", ["leg-left", "leg-right"]],
]);

const isPlace = (value: string): value is Place => PLACES.some((place) => place === value);

export const isRegion = (value: string): boolean => {
  return REGION_SET.has(value);
};

export const byAnatomy = (a: string, b: string): number => {
  const ia = REGION_ORDER.indexOf(a);
  const ib = REGION_ORDER.indexOf(b);
  // A known region always comes before one we cannot place, and unknown ones
  // keep a plain value order so the result never depends on input order.
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  if (a === b) return 0;
  return a < b ? -1 : 1;
};

export const placesOf = (region: string): Place[] => {
  const sides = SIDES.get(region);
  if (sides !== undefined) return [...sides];
  if (isPlace(region)) return [region];
  return [];
};

export const isBackPlace = (place: Place): boolean => {
  return BACK_PLACES.has(place);
};

export const regionForPlace = (place: Place, mentioned: readonly string[]): string | null => {
  // A named side is more specific than the whole limb, so it wins when both
  // are mentioned; the limb is only used when its own side is absent.
  if (mentioned.includes(place)) return place;
  const limb = place.replace(/-(?:left|right)$/, "");
  return mentioned.includes(limb) ? limb : null;
};

export const assignColumns = (regions: readonly string[]): Column[] => {
  const taken: Record<Column, number> = { left: 0, right: 0 };
  return regions.map((region): Column => {
    // The figure is seen from the front, so the person's right side sits in
    // the viewer's left column, and the person's left in the right column.
    if (region.endsWith("-right")) {
      taken.left += 1;
      return "left";
    }
    if (region.endsWith("-left")) {
      taken.right += 1;
      return "right";
    }
    // A place without a side goes where there is more room; a tie keeps it on
    // the left so the result is stable.
    const column: Column = taken.left <= taken.right ? "left" : "right";
    taken[column] += 1;
    return column;
  });
};
