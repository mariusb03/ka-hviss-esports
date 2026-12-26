import type { HistoryCoverage } from "../data/team-history";

export default function HistoryNotice({ coverage, retry }: { coverage: HistoryCoverage; retry: () => void }) {
  const { missingMonths, partial } = coverage;
  if (!missingMonths.length && !partial) return null;
  return (
    <div className="history-notice" role="status">
      <strong>Incomplete match history</strong>
      <p>
        {missingMonths.length > 0 && "Missing archive months — " + missingMonths.join(", ") + ". "}
        {partial && "Some player histories are unavailable. "}
        Totals and rankings are provisional.
      </p>
      <button type="button" className="surface-button" onClick={retry}>
        Retry history
      </button>
      {missingMonths.length > 0 && (
        <button type="button" className="surface-button" onClick={() => window.location.reload()}>
          Reload page
        </button>
      )}
    </div>
  );
}
