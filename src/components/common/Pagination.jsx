import { Fragment } from 'react';

// ==========================================
// מעבר בין עמודים - באותו עיצוב כמו שורות הדרישה בסל
// page מתחיל מ-1. unit = מה נספר ("שורות", "דרישות")
// ==========================================
export default function Pagination({ page, pageSize, total, onChange, unit = 'שורות' }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (totalPages <= 1 || total === 0) return null;
  return (
    <nav aria-label="מעבר בין עמודים" className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-6 p-4 bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
      <span className="text-sm font-semibold text-gray-500 dark:text-gray-400">
        מציג <span className="text-gray-900 dark:text-gray-200">{(page - 1) * pageSize + 1}</span> עד <span className="text-gray-900 dark:text-gray-200">{Math.min(page * pageSize, total)}</span> מתוך <span className="text-gray-900 dark:text-gray-200">{total}</span> {unit}
      </span>

      <div className="flex items-center gap-1.5 p-1 bg-gray-50 dark:bg-gray-900/50 rounded-xl">
        <button
          type="button"
          onClick={() => onChange(Math.max(1, page - 1))}
          disabled={page === 1}
          className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-bold text-gray-600 dark:text-gray-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-white dark:hover:bg-gray-700 hover:shadow-sm transition-all cursor-pointer"
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" /></svg>
          הקודם
        </button>

        <div className="hidden sm:flex items-center gap-1 px-2 border-x border-gray-200 dark:border-gray-700">
          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter(p => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
            .map((item, i, arr) => (
              <Fragment key={item}>
                {i > 0 && arr.at(i - 1) !== item - 1 && <span className="text-gray-400 px-1 font-bold">...</span>}
                <button
                  type="button"
                  onClick={() => onChange(item)}
                  aria-current={page === item ? 'page' : undefined}
                  className={`min-w-[32px] h-8 flex items-center justify-center rounded-lg text-sm font-bold transition-all cursor-pointer ${
                    page === item
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'text-gray-600 dark:text-gray-400 hover:bg-white dark:hover:bg-gray-700 hover:shadow-sm'
                  }`}
                >
                  {item}
                </button>
              </Fragment>
            ))}
        </div>

        <button
          type="button"
          onClick={() => onChange(Math.min(totalPages, page + 1))}
          disabled={page === totalPages}
          className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-bold text-gray-600 dark:text-gray-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-white dark:hover:bg-gray-700 hover:shadow-sm transition-all cursor-pointer"
        >
          הבא
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" /></svg>
        </button>
      </div>
    </nav>
  );
}
