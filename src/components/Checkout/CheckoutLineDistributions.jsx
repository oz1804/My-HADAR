import React, { useState } from 'react';
import CheckoutLineDistributionRow from './CheckoutLineDistributionRow';
import { messagesFor } from '../../utils/validationEngine';
import { FieldMessageBelow } from '../Validation/FieldMessage';

// מעל 5 חלוקות בשורה - דפדוף, 5 בכל עמוד
const DIST_PAGE_SIZE = 5;

const Chevron = ({ d }) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-3.5 h-3.5" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

export default function CheckoutLineDistributions({ 
  line, 
  onAddDist, 
  onDistFieldChange, 
  onRemoveDist,
  onCopyToOtherLines,         // "החל על שורות אחרות" (רק כשיש בסל עוד שורות)
  lineMessages = [],          // הודעות השורה (מוצגות כאן רק אלה של "חלוקה תקציבית")
  distMessages = () => []     // (distId) => הודעות שורת החלוקה
}) {
  const sectionMessages = messagesFor(lineMessages, 'distributions');
  const distributions = line.distributions || [];
  
  // חישוב כמות כוללת שחולקה כדי להציג חיווי למשתמש
  const totalAllocated = distributions.reduce((sum, d) => sum + (Number(d.quantity) || 0), 0);
  const isBalanced = totalAllocated === line.quantity;

  // --- דפדוף ---
  // חלוקה שנוספה -> קופצים לעמוד האחרון (שם היא נמצאת). מחיקה -> העמוד נשאר בטווח
  const pageCount = Math.max(1, Math.ceil(distributions.length / DIST_PAGE_SIZE));
  const [page, setPage] = useState(0);
  const [seenCount, setSeenCount] = useState(distributions.length);
  if (distributions.length !== seenCount) {
    setSeenCount(distributions.length);
    if (distributions.length > seenCount) setPage(pageCount - 1);
  }
  const currentPage = Math.min(page, pageCount - 1);
  const paged = distributions.length > DIST_PAGE_SIZE;
  const firstIdx = currentPage * DIST_PAGE_SIZE;
  const pageDists = paged ? distributions.slice(firstIdx, firstIdx + DIST_PAGE_SIZE) : distributions;
  // עמודים שיש בהם חלוקה עם שגיאה - מסומנים בנקודה אדומה כדי ששגיאה לא תתחבא בעמוד אחר
  const pagesWithErrors = new Set(
    distributions
      .map((d, i) => (distMessages(d.id).some(m => m.severity === 'ERROR') ? Math.floor(i / DIST_PAGE_SIZE) : -1))
      .filter(i => i >= 0)
  );

  return (
    <div className="mt-6 pt-5 border-t border-dashed border-gray-300 dark:border-gray-600 bg-gray-50/30 dark:bg-gray-900/10 rounded-b-xl px-2 pb-2">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <h4 className="text-sm font-black text-gray-800 dark:text-gray-200 uppercase tracking-wider flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-purple-600">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            חלוקה תקציבית (Distributions)
          </h4>
          
          {/* חיווי איזון */}
          <div className={`text-xs font-bold px-2 py-1 rounded-md ${
            isBalanced 
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' 
              : 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400'
          }`}>
            חולק: {totalAllocated} / {line.quantity}
          </div>
          <span data-validation-field="distributions" className="contents">
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onCopyToOtherLines && distributions.length > 0 && (
            <button
              type="button"
              onClick={onCopyToOtherLines}
              title="העתקת החלוקה של השורה הזו לשורות אחרות בסל (החלוקות הקיימות בהן יוחלפו)"
              className="text-xs font-bold text-purple-700 border border-purple-200 hover:bg-purple-50 dark:border-purple-800 dark:text-purple-300 dark:hover:bg-purple-900/30 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 0 1-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 0 1 1.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 0 0-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 0 1-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 0 0-3.375-3.375h-1.5a1.125 1.125 0 0 1-1.125-1.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H9.75" />
              </svg>
              החל על שורות אחרות
            </button>
          )}
          <button 
            onClick={() => onAddDist(line.id)}
            className="text-xs font-bold text-purple-700 bg-purple-100 hover:bg-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:hover:bg-purple-900/50 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
          >
            <span>+</span> הוסף חלוקה (Split)
          </button>
        </div>
      </div>

      <FieldMessageBelow messages={sectionMessages} className="-mt-2 mb-3" />

      <div className="flex flex-col gap-2">
        {pageDists.map((dist, idx) => (
          <CheckoutLineDistributionRow 
            key={dist.id}
            dist={dist}
            line={line}
            index={(paged ? firstIdx : 0) + idx}
            onDistFieldChange={onDistFieldChange}
            onRemoveDist={onRemoveDist}
            canRemove={distributions.length > 1}
            messages={distMessages(dist.id)}
          />
        ))}
      </div>

      {paged && (
        <nav
          aria-label="דפדוף בשורות החלוקה"
          data-testid="dist-pager"
          className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-3 border-t border-dashed border-gray-200 dark:border-gray-700"
        >
          <span className="text-xs sm:text-sm font-semibold text-gray-500 dark:text-gray-400" data-testid="dist-pager-info">
            מציג חלוקות {firstIdx + 1}–{Math.min(firstIdx + DIST_PAGE_SIZE, distributions.length)} מתוך {distributions.length}
          </span>
          {pagesWithErrors.size > 0 && (
            <span className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
              <span className="w-2 h-2 rounded-full bg-rose-500" aria-hidden="true"></span>
              בעמוד יש שגיאה
            </span>
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage(Math.max(0, currentPage - 1))}
              aria-disabled={currentPage === 0}
              className={`h-8 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition-colors ${currentPage === 0 ? 'border-gray-100 text-gray-300 dark:border-gray-800 dark:text-gray-600 cursor-default' : 'border-gray-200 text-gray-700 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-700 cursor-pointer'}`}
            >
              <Chevron d="m8.25 4.5 7.5 7.5-7.5 7.5" />
              הקודם
            </button>
            {Array.from({ length: pageCount }, (_, i) => {
              const hasError = pagesWithErrors.has(i);
              const active = i === currentPage;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPage(i)}
                  aria-current={active ? 'page' : undefined}
                  aria-label={`עמוד ${i + 1}${hasError ? ', יש בו שגיאה' : ''}`}
                  data-has-error={hasError ? 'true' : undefined}
                  className={`relative min-w-8 h-8 px-2 rounded-lg border text-xs font-black transition-colors cursor-pointer ${active ? 'bg-purple-600 border-purple-600 text-white' : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
                >
                  {i + 1}
                  {hasError && <span className="absolute -top-1 -start-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-gray-800" aria-hidden="true"></span>}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setPage(Math.min(pageCount - 1, currentPage + 1))}
              aria-disabled={currentPage === pageCount - 1}
              className={`h-8 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition-colors ${currentPage === pageCount - 1 ? 'border-gray-100 text-gray-300 dark:border-gray-800 dark:text-gray-600 cursor-default' : 'border-gray-200 text-gray-700 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-700 cursor-pointer'}`}
            >
              הבא
              <Chevron d="M15.75 19.5 8.25 12l7.5-7.5" />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}