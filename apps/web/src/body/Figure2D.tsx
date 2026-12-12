import type { ReactElement } from "react";
import { isBackPlace, placesOf, type Place } from "./places";
import type { Point } from "./threads";

// Where each place sits on a small figure seen from the front, so the person's
// left is the viewer's right. Back places are drawn as rings.
const SPOTS: Record<Place, Point> = {
  head: { x: 30, y: 11 },
  neck: { x: 30, y: 21 },
  chest: { x: 30, y: 32 },
  "spine-thoracic": { x: 30, y: 33 },
  "arm-right": { x: 14, y: 45 },
  "arm-left": { x: 46, y: 45 },
  abdomen: { x: 30, y: 46 },
  pelvis: { x: 30, y: 55 },
  "spine-lumbar": { x: 30, y: 50 },
  "hip-right": { x: 24, y: 57 },
  "hip-left": { x: 36, y: 57 },
  "leg-right": { x: 25, y: 80 },
  "leg-left": { x: 35, y: 80 },
};

/** The body as a flat figure. A region without a side lights both sides. */
export function Figure2D({ regions, selected }: { regions: string[]; selected: string | null }): ReactElement {
  return (
    <svg viewBox="0 0 60 100" className="body-canvas" role="img" aria-hidden="true" style={{ padding: "10px 0" }}>
      <circle cx="30" cy="11" r="7" fill="#cacdbf" />
      <path d="M19 21h22l5 26-4 1-4-16v20l2 44h-7l-3-35-3 35h-7l2-44V32l-4 16-4-1z" fill="#cacdbf" />
      {regions.flatMap((region) => {
        const places = placesOf(region);
        const isSelected = selected === null || selected === region;
        return places.map((place) => {
          const { x, y } = SPOTS[place];
          return isBackPlace(place) ? (
            <circle key={`${region}-${place}`} data-place={place} cx={x} cy={y} r="4.2" fill="none" stroke="#3f6f5f" strokeWidth="2" opacity={isSelected ? 1 : 0.3} />
          ) : (
            <circle key={`${region}-${place}`} data-place={place} cx={x} cy={y} r="3.6" fill="#3f6f5f" opacity={isSelected ? (places.length > 1 ? 0.6 : 1) : 0.25} />
          );
        });
      })}
    </svg>
  );
}
