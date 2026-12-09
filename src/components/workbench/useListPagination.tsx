import { useState } from "react";
import { Pagination } from "./Workbench";

/** Page only the rendered list; callers retain the full array for totals and selection. */
export function useListPagination<T>(rows: readonly T[], resetKey: string, label: string) {
  const [state, setState] = useState({ key: resetKey, page: 1, size: "10" });
  const size = state.size;
  const pages = Math.max(1, Math.ceil(rows.length / Number(size)));
  const page = Math.min(state.key === resetKey ? state.page : 1, pages);
  if (state.key !== resetKey || state.page !== page) setState({ key: resetKey, page, size });
  return {
    items: rows.slice((page - 1) * Number(size), page * Number(size)),
    pagination: rows.length > 10 ? <nav aria-label={label}>
      <Pagination page={page} pages={pages} size={size}
        onPage={next => setState({ key: resetKey, page: next, size })}
        onSize={next => setState({ key: resetKey, page: 1, size: next })} />
    </nav> : null,
  };
}
