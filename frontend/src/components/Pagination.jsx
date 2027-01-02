import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Paginate AFTER filtering. Exports and dashboard totals still use every matching row.
export function usePagination(records, filterKey = "") {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const pages = Math.max(1, Math.ceil(records.length / size));
  const current = Math.min(page, pages);
  useEffect(() => { setPage(1); }, [filterKey, size]);
  useEffect(() => { if (page > pages) setPage(pages); }, [page, pages]);
  const start = (current - 1) * size;
  return { rows: records.slice(start, start + size), total: records.length,
    start, page: current, pages, size, setPage, setSize };
}
export default function Pagination({ controls }) {
  const { total, start, page, pages, size, setPage, setSize } = controls;
  return <div className="table-pagination">
    <span aria-live="polite">{total ? start + 1 : 0}–{Math.min(start + size, total)} of {total} records</span>
    <label>Rows per page <select aria-label="Rows per page" value={size} onChange={e => setSize(Number(e.target.value))}>
      {[10,25,50].map(n => <option key={n} value={n}>{n}</option>)}
    </select></label>
    <div className="pagination-buttons">
      <button className="button button-outline" aria-label="Previous page" disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft size={17}/></button>
      <span>Page {page} of {pages}</span>
      <button className="button button-outline" aria-label="Next page" disabled={page === pages} onClick={() => setPage(page + 1)}><ChevronRight size={17}/></button>
    </div>
  </div>;
}
