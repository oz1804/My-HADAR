import { agreementsForItem } from '../../utils/blanketAgreements';

// ==========================================
// סימון פריט שכלול בהזמנת מסגרת פעילה ("מסגרת 348000110").
// בשורת שירות מהמסגרת - מספר המסגרת שלה. ב-title: ספק, מחיר במסגרת ותוקף
// ==========================================
const fmtDate = (iso) => (iso ? iso.split('-').reverse().join('.') : '');

export default function BlanketBadge({ item, className = '' }) {
  if (!item) return null;
  const list = item.isBlanketService
    ? [{ poNumber: item.poNumber, supplierName: item.supplierName, unitPrice: item.price, endDate: item.endDate, lineNum: item.lineNum }]
    : agreementsForItem(item.id);
  if (list.length === 0) return null;
  const first = list[0];
  const title = list.map(a => `הזמנת מסגרת ${a.poNumber} · שורה ${a.lineNum}${a.supplierName ? ` · ${a.supplierName}` : ''}${a.unitPrice ? ` · ₪${Number(a.unitPrice).toLocaleString()} ליחידה` : ''}${a.endDate ? ` · בתוקף עד ${fmtDate(a.endDate)}` : ''}`).join('\n');
  return (
    <span
      data-testid="blanket-badge"
      title={title}
      className={`inline-flex items-center gap-1 font-sans text-[10px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap bg-indigo-50 text-indigo-700 border border-indigo-100 dark:bg-indigo-900/30 dark:text-indigo-300 dark:border-indigo-800/60 ${className}`}
    >
      <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.2} stroke="currentColor" className="w-3 h-3"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" /></svg>
      מסגרת <bdi dir="ltr">{first.poNumber}</bdi>{list.length > 1 && <span> +{list.length - 1}</span>}
    </span>
  );
}
