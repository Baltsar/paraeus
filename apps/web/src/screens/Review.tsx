import type { ReactElement } from "react";
import { totals, useReview } from "../ai/review";
import { cloudBuild } from "../build";
import { reviewSourceName } from "../copy";
import { saveReviewCsv } from "../online/sendReview";
import { hrefFor } from "../router";
import { ArrowIcon, GapIcon, useCopy } from "../ui";
import { ClosingCard } from "./ClosingSheet";

/**
 * `#/granska`, in both review builds: the reviewer's answers counted, and saved
 * as a sheet. In the online build it also opens the closing question, so an
 * answer skipped at a note can still be given here.
 */
export function Review(): ReactElement {
  const { copy } = useCopy();
  const r = copy.review;
  const { marks } = useReview();
  const rows = totals(marks);

  return (
    <div className="wrap stack-lg">
      <a href={hrefFor.overview} className="row" style={{ gap: 6, fontWeight: 600 }}>
        <ArrowIcon back /> {copy.note.back}
      </a>
      <header className="stack">
        <h1 style={{ fontSize: "var(--t-h2)" }}>{r.title}</h1>
        <p className="muted">{r.lead}</p>
      </header>
      {rows.length === 0 ? (
        <p className="empty">
          <GapIcon />
          <span>{r.empty}</span>
        </p>
      ) : (
        <table className="review-table">
          <caption className="visually-hidden">{r.totals}</caption>
          <thead>
            <tr>
              <th scope="col">{r.source}</th>
              <th scope="col">{r.shortForm}</th>
              <th scope="col" className="number">
                {r.right}
              </th>
              <th scope="col" className="number">
                {r.wrong}
              </th>
              <th scope="col" className="number">
                {r.changed}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.kind}-${row.service ?? ""}-${row.shortForm}`}>
                <th scope="row">{reviewSourceName(r, row.kind, cloudBuild, row.service ?? null)}</th>
                <td>{row.shortForm ? r.yes : r.no}</td>
                <td className="number">{row.right}</td>
                <td className="number">{row.wrong}</td>
                <td className="number">{row.changed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <button type="button" className="btn btn-secondary" style={{ justifySelf: "start" }} disabled={marks.length === 0} onClick={() => saveReviewCsv(marks)}>
        {r.saveCsv}
      </button>
      {cloudBuild && <ClosingCard />}
    </div>
  );
}
