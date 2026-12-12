import type { ReactElement } from "react";
import { Figure2D } from "../body/Figure2D";
import { byAnatomy, isBackPlace, placesOf } from "../body/places";
import { hrefFor } from "../router";
import { ArrowIcon, regionName, useCopy } from "../ui";

export type RegionEntry = { value: string; documentIds: string[] };

/**
 * A summary of the body screen, and the way there. Head to feet like the slots
 * on that screen, so that the two never disagree. The list next to the figure is
 * the full content, so a screen reader misses nothing: the figure only shows it.
 */
export function BodyMap({ regions }: { regions: RegionEntry[] }): ReactElement {
  const { copy } = useCopy();
  if (regions.length === 0) return <p className="muted">{copy.overview.noRegions}</p>;
  const places = [...regions].sort((a, b) => byAnatomy(a.value, b.value));
  const values = places.map((region) => region.value);

  return (
    <div className="stack body-map">
      <div className="body-panel">
        <Figure2D regions={values} selected={null} />
        {values.flatMap(placesOf).some(isBackPlace) && <p className="muted">{copy.body.backHint}</p>}
        <ul className="region-list" aria-label={copy.overview.body}>
          {places.map(({ value, documentIds }) => (
            <li key={value}>
              {/* The space keeps the words apart in the link's accessible name. */}
              <a href={hrefFor.bodyAt(value)}>
                <span>{regionName(value, copy)}</span>{" "}
                <span className="count">
                  <span aria-hidden="true">{documentIds.length}</span>
                  <span className="visually-hidden">{copy.atlas.count(documentIds.length)}</span>
                </span>
                <ArrowIcon size={14} />
              </a>
            </li>
          ))}
        </ul>
      </div>
      <a className="btn btn-quiet body-all" href={hrefFor.body}>
        {copy.overview.seeBody}
      </a>
    </div>
  );
}
