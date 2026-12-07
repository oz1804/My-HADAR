import { useEffect, useMemo, useState } from 'react';
import data from '../../data/data.json';
import { Icon } from '../Requisitions/RequisitionUiParts';
import Pagination from '../common/Pagination';
import { Badge, Ltr, ToolPage } from './toolsUi';
import { formatDay, money } from './toolsFormat';
import { getRequisitionReportRows } from '../../services/requisitionReportService';
import {
  STAGES, EMPTY_REPORT_FILTERS, compareReportRows, indexReportRows, matchesReportSearch, matchesReportFilters, reportFilterChips
} from '../../utils/requisitionReport';

// ==========================================
// דוח בקרה ומעקב אחרי דרישות רכש - שורה לכל שורת דרישה
// פתוח רק לחברי UMX|HADAR_REQ_REPORT ולמנהלי המערכת (allowed, לפי toolLinks.requiredRoles)
// ==========================================
const PAGE_SIZE = 25;
const labelCls = 'block text-xs font-bold text-gray-600 dark:text-gray-300 mb-1.5';
const inputCls = 'w-full p-2.5 text-sm rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white outline-none focus:border-blue-500 transition-colors';
const DASH = <span className="text-gray-300 dark:text-gray-600">—</span>;

const num = (n) => (n == null ? DASH : <Ltr>{Number(n).toLocaleString()}</Ltr>);

// פער בימים בין הנדרש לצפוי: חיובי = איחור
function Gap({ days }) {
  if (days == null) return DASH;
  const tone = days > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400';
  return <span className={`font-bold ${tone}`} title={days > 0 ? `איחור של ${days} ימים` : days < 0 ? `${-days} ימים לפני הנדרש` : 'בזמן'}><Ltr>{days > 0 ? `+${days}` : days}</Ltr></span>;
}

// ==========================================
// פאנל הסינון
// ==========================================
function TextFilter({ label, value, onChange, placeholder }) {
  return (
    <div className="min-w-0">
      <label className={labelCls}>{label}</label>
      <input type="text" aria-label={label} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={inputCls} />
    </div>
  );
}

function SelectFilter({ label, value, onChange, options }) {
  return (
    <div className="min-w-0">
      <label className={labelCls}>{label}</label>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} cursor-pointer`}>
        <option value="">הכל</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

const EXP_TYPE_OPTIONS = (data.expenditureTypes || []).map(t => ({ value: String(t.id), label: t.name }));
const EXP_ORG_OPTIONS = (data.expenditureOrganizations || []).map(o => ({ value: String(o.id), label: o.name }));
const UNIT_OPTIONS = (data.organizationUnits || []).map(u => ({ value: String(u.id), label: `${u.code} - ${u.name}` }));

function ReportFilters({ filters, onChange, onClear, resultCount }) {
  const set = (patch) => onChange({ ...filters, ...patch });
  const text = (key, label, placeholder) => <TextFilter key={key} label={label} value={filters[key]} placeholder={placeholder} onChange={(v) => set({ [key]: v })} />;
  return (
    <div id="report-filters" className="mb-5 p-4 md:p-5 rounded-2xl bg-gray-50 dark:bg-gray-900/40 border border-gray-100 dark:border-gray-700">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* מתג: דרישות מבוטלות */}
        <div className="min-w-0">
          <span className={labelCls}>דרישות מבוטלות</span>
          <label className="flex items-center gap-2.5 h-[42px] cursor-pointer select-none">
            <input
              type="checkbox" role="switch" aria-label="הסתר דרישות מבוטלות"
              checked={filters.hideCancelled} onChange={(e) => set({ hideCancelled: e.target.checked })}
              className="peer sr-only"
            />
            <span aria-hidden="true" className="relative w-10 h-6 rounded-full bg-gray-300 dark:bg-gray-600 peer-checked:bg-blue-600 transition-colors after:content-[''] after:absolute after:top-0.5 after:start-0.5 after:w-5 after:h-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:-translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500"></span>
            <span className="text-sm font-semibold text-gray-700 dark:text-gray-200">{filters.hideCancelled ? 'מוסתרות' : 'מוצגות'}</span>
          </label>
        </div>

        {/* סטטוס אספקה */}
        <fieldset className="min-w-0">
          <legend className={labelCls}>סטטוס אספקה</legend>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600">
            {[['', 'הכל'], ['DELIVERED', 'סופק'], ['NOT_DELIVERED', 'לא סופק']].map(([v, l]) => (
              <button key={v || 'all'} type="button" aria-pressed={filters.delivery === v} onClick={() => set({ delivery: v })}
                className={`py-1.5 rounded-lg text-sm font-bold transition-colors cursor-pointer ${filters.delivery === v ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'}`}>{l}</button>
            ))}
          </div>
        </fieldset>

        {/* טווח תאריכים - לפי תאריך יצירה או תאריך נדרש */}
        <fieldset className="min-w-0 sm:col-span-2">
          <legend className={labelCls}>טווח תאריכים</legend>
          <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2">
            <select aria-label="לפי תאריך" value={filters.dateField} onChange={(e) => set({ dateField: e.target.value })} className={`${inputCls} cursor-pointer col-span-2 sm:col-span-1`}>
              <option value="creation">תאריך יצירה</option>
              <option value="needBy">תאריך נדרש</option>
            </select>
            <input type="date" aria-label="מתאריך" value={filters.dateFrom} max={filters.dateTo || undefined} onChange={(e) => set({ dateFrom: e.target.value })} className={inputCls} />
            <input type="date" aria-label="עד תאריך" value={filters.dateTo} min={filters.dateFrom || undefined} onChange={(e) => set({ dateTo: e.target.value })} className={inputCls} />
          </div>
        </fieldset>

        {text('requisitionNumber', 'מספר דרישה (ERP או HDR)')}
        {text('poNumber', 'מספר הזמנה')}
        {text('projectCode', 'מספר פרויקט')}
        {text('taskCode', 'מספר משימה')}
        <SelectFilter label="סוג הוצאה" value={filters.expenditureTypeId} onChange={(v) => set({ expenditureTypeId: v })} options={EXP_TYPE_OPTIONS} />
        <SelectFilter label="ארגון מממן" value={filters.expenditureOrgId} onChange={(v) => set({ expenditureOrgId: v })} options={EXP_ORG_OPTIONS} />
        {text('requesterName', 'שם המזמין', 'שם פרטי ו/או משפחה')}
        <SelectFilter label="יחידה ארגונית של המזמין" value={filters.requesterUnitId} onChange={(v) => set({ requesterUnitId: v })} options={UNIT_OPTIONS} />
        {text('creatorName', 'יוצר הדרישה')}
        {text('maintenanceCode', 'קוד תחזוקנית')}
        {text('workOrder', 'פק"ע')}
        {text('sku', 'פריט (מק"ט)')}
        {text('itemDescription', 'תיאור פריט')}
        {text('manufacturerPartNumber', 'מק"ט יצרן / שרטוט')}
      </div>
      <div className="flex items-center justify-between gap-3 mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
        <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">{resultCount} שורות תואמות</span>
        <button type="button" onClick={onClear} className="text-sm font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">ניקוי הסינון</button>
      </div>
    </div>
  );
}

// ==========================================
// הטבלה: כותרת בשתי שורות (קבוצה ועמודות)
// ==========================================
const GROUPS = [
  { label: 'דרישה', cols: ['מספר', 'נוצרה', 'שורה', 'שלב'] },
  { label: 'הזמנה', cols: ['מספר', 'הוראת משיכה', 'שורה'] },
  { label: 'פריט', cols: ['מק"ט', 'תיאור', 'מק"ט יצרן / שרטוט'] },
  { label: 'תאריכי אספקה', cols: ['נדרש', 'צפוי', 'פער (ימים)'] },
  { label: 'כמות', cols: ['נדרשת', 'הוזמנה', 'סופקה'] },
  { label: 'סכום שורה' },
  { label: 'שם המזמין' },
  { label: 'יחידת המזמין' },
  { label: 'קניין' },
  { label: 'ספק' },
  { label: 'סעיף תקציבי', cols: ['פרויקט', 'משימה', 'תיאור משימה', 'סוג הוצאה', 'ארגון מממן'] }
];

const th = 'px-3 py-2 text-start font-bold whitespace-nowrap';
const td = 'px-3 py-2.5 align-top';
const groupStart = 'border-s border-gray-200 dark:border-gray-700';

// הסעיפים התקציביים: שורה לכל סעיף, בגובה קבוע כדי שיתיישרו בין העמודות
const DistCell = ({ row, field, className = '' }) => (
  <td className={`${td} ${className}`}>
    {row.distributions.length === 0 ? DASH : row.distributions.map((d, i) => (
      <div key={i} className="h-5 leading-5 whitespace-nowrap truncate max-w-[220px]" title={d[field] || undefined}>{d[field] || DASH}</div>
    ))}
  </td>
);

function ReportTable({ rows }) {
  return (
    <div className="hidden md:block overflow-x-auto rounded-2xl border border-gray-100 dark:border-gray-700 custom-scrollbar">
      <table className="w-full text-xs" data-testid="report-table">
        <thead className="bg-gray-50 dark:bg-gray-900/50 text-gray-500 dark:text-gray-400">
          <tr>
            {GROUPS.map((g, gi) => (
              <th key={g.label} colSpan={g.cols?.length || 1} rowSpan={g.cols ? 1 : 2}
                className={`${th} text-gray-700 dark:text-gray-200 ${g.cols ? 'text-center! border-b border-gray-200 dark:border-gray-700' : 'align-bottom'} ${gi > 0 ? groupStart : 'sticky start-0 z-10 bg-gray-50 dark:bg-gray-900'}`}>
                {g.label}
              </th>
            ))}
          </tr>
          <tr>
            {GROUPS.filter(g => g.cols).flatMap((g) => g.cols.map((c, ci) => (
              <th key={`${g.label}-${c}`} className={`${th} font-semibold ${ci === 0 && g.label !== 'דרישה' ? groupStart : ''} ${g.label === 'דרישה' && ci === 0 ? 'sticky start-0 z-10 bg-gray-50 dark:bg-gray-900' : ''}`}>{c}</th>
            )))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60 text-gray-700 dark:text-gray-200">
          {rows.map(r => (
            <tr key={r.key} data-testid="report-row" className={`hover:bg-blue-50/40 dark:hover:bg-gray-700/30 ${r.cancelled ? 'opacity-60' : ''}`}>
              <td className={`${td} sticky start-0 z-[1] bg-white dark:bg-gray-800 font-bold text-gray-900 dark:text-white`}>
                {r.requisitionNumber ? <Ltr>{r.requisitionNumber}</Ltr> : <span className="text-gray-400 font-semibold">טרם נוצרה</span>}
                <div className="text-[10px] font-semibold text-gray-400 dark:text-gray-500" data-testid="report-hadar"><Ltr>{r.hadarNumber}</Ltr></div>
              </td>
              <td className={`${td} whitespace-nowrap`} data-testid="report-created">{r.creationDate ? formatDay(r.creationDate) : DASH}</td>
              <td className={td}>{r.lineNumber}</td>
              <td className={td}><Badge tone={STAGES[r.stage].tone}>{STAGES[r.stage].label}</Badge></td>

              <td className={`${td} ${groupStart} font-semibold`}>{r.poNumber ? <Ltr>{r.poNumber}</Ltr> : DASH}</td>
              <td className={td}>{r.releaseNumber ? <Ltr>{r.releaseNumber}</Ltr> : DASH}</td>
              <td className={td}>{r.poLineNumber ?? DASH}</td>

              <td className={`${td} ${groupStart} whitespace-nowrap`}>{r.sku ? <Ltr>{r.sku}</Ltr> : <span className="text-gray-400">ללא מק"ט</span>}</td>
              <td className={`${td} min-w-[220px] max-w-[280px]`}><span className="line-clamp-2" title={r.itemDescription}>{r.itemDescription}</span></td>
              <td className={`${td} whitespace-nowrap`}>{r.manufacturerPartNumber ? <Ltr>{r.manufacturerPartNumber}</Ltr> : DASH}</td>

              <td className={`${td} ${groupStart} whitespace-nowrap`}>{r.needByDate ? formatDay(r.needByDate) : DASH}</td>
              <td className={`${td} whitespace-nowrap`}>{r.expectedDate ? formatDay(r.expectedDate) : DASH}</td>
              <td className={td}><Gap days={r.gapDays} /></td>

              {r.isService ? (
                <td colSpan={3} className={`${td} ${groupStart} text-gray-400 dark:text-gray-500 text-center`}>שורת שירות</td>
              ) : (
                <>
                  <td className={`${td} ${groupStart}`}>{num(r.quantityRequired)}</td>
                  <td className={td}>{num(r.quantityOrdered)}</td>
                  <td className={td}>
                    <span className={r.delivered ? 'font-bold text-emerald-600 dark:text-emerald-400' : ''}>{num(r.quantityReceived)}</span>
                  </td>
                </>
              )}

              <td className={`${td} ${groupStart} whitespace-nowrap font-bold text-gray-900 dark:text-white`}><Ltr>{money(r.amount)}</Ltr></td>
              <td className={`${td} ${groupStart} whitespace-nowrap`}>{r.requesterName || DASH}</td>
              <td className={`${td} ${groupStart} whitespace-nowrap`} title={r.requesterUnitName || undefined}>{r.requesterUnitCode ? <Ltr>{r.requesterUnitCode}</Ltr> : DASH}</td>
              <td className={`${td} ${groupStart} whitespace-nowrap`}>{r.buyerName || DASH}</td>
              <td className={`${td} ${groupStart} whitespace-nowrap`}>{r.supplierName || DASH}</td>

              <DistCell row={r} field="projectCode" className={groupStart} />
              <DistCell row={r} field="taskCode" />
              <DistCell row={r} field="taskName" />
              <DistCell row={r} field="expenditureType" />
              <DistCell row={r} field="expenditureOrg" />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ==========================================
// כרטיסים (מסכים צרים)
// ==========================================
const CardField = ({ label, children }) => (
  <div className="min-w-0">
    <div className="text-[11px] font-bold text-gray-500 dark:text-gray-400">{label}</div>
    <div className="text-sm font-semibold text-gray-900 dark:text-white mt-0.5">{children}</div>
  </div>
);

function ReportCards({ rows }) {
  return (
    <div className="md:hidden space-y-3">
      {rows.map(r => (
        <article key={r.key} data-testid="report-card" className={`p-4 rounded-2xl border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-sm ${r.cancelled ? 'opacity-60' : ''}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="font-black text-gray-900 dark:text-white">דרישה <Ltr>{r.requisitionNumber || r.hadarNumber}</Ltr> · שורה {r.lineNumber}{r.requisitionNumber && <span className="text-xs font-semibold text-gray-400"> · <Ltr>{r.hadarNumber}</Ltr></span>}</div>
            <Badge tone={STAGES[r.stage].tone}>{STAGES[r.stage].label}</Badge>
          </div>
          {r.creationDate && <div className="text-xs text-gray-500 dark:text-gray-400" data-testid="report-card-created">נוצרה {formatDay(r.creationDate)}</div>}
          <div className="mt-1 text-sm text-gray-700 dark:text-gray-200">{r.itemDescription}</div>
          <div className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            {r.sku ? <>מק"ט <Ltr>{r.sku}</Ltr></> : 'ללא מק"ט'}{r.manufacturerPartNumber && <> · יצרן/שרטוט <Ltr>{r.manufacturerPartNumber}</Ltr></>}
          </div>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <CardField label="הזמנה">{r.poNumber ? <><Ltr>{r.poNumber}</Ltr>{r.releaseNumber && <> · משיכה <Ltr>{r.releaseNumber}</Ltr></>}{r.poLineNumber != null && <> · שורה {r.poLineNumber}</>}</> : DASH}</CardField>
            <CardField label="סכום שורה"><Ltr>{money(r.amount)}</Ltr></CardField>
            <CardField label="נדרש / צפוי">{r.needByDate ? formatDay(r.needByDate) : DASH} / {r.expectedDate ? formatDay(r.expectedDate) : DASH} <Gap days={r.gapDays} /></CardField>
            <CardField label="כמות (נדרשת / הוזמנה / סופקה)">{r.isService ? <span className="text-gray-400">שורת שירות</span> : <>{num(r.quantityRequired)} / {num(r.quantityOrdered)} / {num(r.quantityReceived)}</>}</CardField>
            <CardField label="מזמין">{r.requesterName || DASH}{r.requesterUnitCode && <span className="text-gray-500"> · <Ltr>{r.requesterUnitCode}</Ltr></span>}</CardField>
            <CardField label="קניין / ספק">{r.buyerName || DASH}{r.supplierName && <span className="text-gray-500"> · {r.supplierName}</span>}</CardField>
          </div>
          {r.distributions.length > 0 && (
            <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700 space-y-1">
              <div className="text-[11px] font-bold text-gray-500 dark:text-gray-400">סעיף תקציבי</div>
              {r.distributions.map((d, i) => (
                <div key={i} className="text-xs text-gray-700 dark:text-gray-200">
                  <Ltr className="font-bold">{d.projectCode}</Ltr> · <Ltr>{d.taskCode}</Ltr> {d.taskName}{d.expenditureType && ` · ${d.expenditureType}`}{d.expenditureOrg && ` · ${d.expenditureOrg}`}
                </div>
              ))}
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

// ==========================================
// המסך
// ==========================================
export default function RequisitionTrackingReport({ allowed, requisitions, onBack }) {
  const [result, setResult] = useState(null);         // { source, rows } - השורות של רשימת הדרישות שנטענה
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(EMPTY_REPORT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [pageState, setPageState] = useState({ key: '', page: 1 });

  useEffect(() => {
    if (!allowed) return undefined;
    let cancelled = false;
    getRequisitionReportRows({ requisitions })
      .then(rows => { if (!cancelled) { setResult({ source: requisitions, rows }); setError(null); } })
      .catch(err => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [allowed, requisitions]);

  const loading = !error && (!result || result.source !== requisitions);
  const indexed = useMemo(() => indexReportRows(result?.rows || []), [result]);
  const filtered = useMemo(
    () => indexed.filter(ix => matchesReportSearch(ix, search) && matchesReportFilters(ix.row, filters)).map(ix => ix.row)
      .sort(compareReportRows),
    [indexed, search, filters]
  );

  const chips = reportFilterChips(filters);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const filterKey = JSON.stringify([search, filters]);
  const page = pageState.key === filterKey ? Math.min(pageState.page, totalPages) : 1;
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const goToPage = (p) => {
    setPageState({ key: filterKey, page: p });
    document.getElementById('report-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const clearAll = () => { setSearch(''); setFilters(EMPTY_REPORT_FILTERS); };

  if (!allowed) {
    return (
      <ToolPage icon="list" title="דוח בקרה ומעקב דרישות רכש" subtitle="כל שורות הדרישות: שלב, הזמנה, אספקה וסעיף תקציבי" onBack={onBack} demo={false}>
        <div data-testid="report-no-access" className="flex items-start gap-3 p-5 rounded-2xl bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700">
          <Icon name="warning" className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-gray-900 dark:text-white">אין לך הרשאה לדוח הזה</p>
            <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">הדוח פתוח לחברי קבוצת הדוח ב-UMX ולמנהלי המערכת. לקבלת הרשאה יש לפנות למנהל המערכת.</p>
          </div>
        </div>
      </ToolPage>
    );
  }

  const delivered = filtered.filter(r => r.delivered).length;
  const late = filtered.filter(r => r.gapDays > 0 && !r.delivered).length;

  return (
    <ToolPage icon="list" title="דוח בקרה ומעקב דרישות רכש" subtitle="כל שורות הדרישות: שלב, הזמנה, אספקה וסעיף תקציבי" onBack={onBack}>
      {/* חיפוש חופשי וכפתור הסינון */}
      <div className="flex gap-2 mb-4">
        <div className="relative flex-1 min-w-0">
          <Icon name="search" className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-gray-400 pointer-events-none" />
          <input
            type="search" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="חיפוש בדוח"
            placeholder='חיפוש חופשי: מזמין, דרישה, הזמנה, פרויקט, סוג הוצאה, ארגון מממן, יחידה, יוצר, קוד תחזוקנית, פק"ע, מק"ט, תיאור, מק"ט יצרן/שרטוט'
            className="w-full ps-9 pe-3 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-gray-800 transition-all outline-none"
          />
        </div>
        <button
          type="button" onClick={() => setShowFilters(v => !v)} aria-expanded={showFilters} aria-controls="report-filters"
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold border transition-colors cursor-pointer shrink-0 ${showFilters || chips.length > 0 ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-900/30 dark:text-blue-300' : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50'}`}
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 0 1-.659 1.591l-5.432 5.432a2.25 2.25 0 0 0-.659 1.591v2.927a2.25 2.25 0 0 1-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 0 0-.659-1.591L3.659 7.409A2.25 2.25 0 0 1 3 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0 1 12 3Z" /></svg>
          סינון
          {chips.length > 0 && <span className="min-w-5 h-5 px-1 rounded-full bg-blue-600 text-white text-[11px] flex items-center justify-center">{chips.length}</span>}
        </button>
      </div>

      {showFilters && <ReportFilters filters={filters} onChange={setFilters} onClear={() => setFilters(EMPTY_REPORT_FILTERS)} resultCount={filtered.length} />}

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-4" aria-label="סינונים פעילים">
          {chips.map(c => (
            <span key={c.keys[0]} className="inline-flex items-center gap-1.5 ps-3 pe-1.5 py-1 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200 text-xs font-bold border border-blue-100 dark:border-blue-800/60">
              {c.label}
              <button type="button" aria-label={`הסר סינון: ${c.label}`}
                onClick={() => setFilters(f => ({ ...f, ...Object.fromEntries(c.keys.map(k => [k, EMPTY_REPORT_FILTERS[k]])) }))}
                className="p-0.5 rounded-full hover:bg-blue-100 dark:hover:bg-blue-800/60 cursor-pointer">
                <Icon name="x" className="w-3.5 h-3.5" strokeWidth={2.5} />
              </button>
            </span>
          ))}
          <button type="button" onClick={() => setFilters(EMPTY_REPORT_FILTERS)} className="text-xs font-bold text-gray-500 dark:text-gray-400 hover:text-blue-600 hover:underline cursor-pointer">נקה הכל</button>
        </div>
      )}

      <div id="report-results" className="scroll-mt-28">
        {error ? (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800/50 text-sm font-semibold text-rose-700 dark:text-rose-300">לא ניתן לטעון את הדוח כרגע. נסה שוב מאוחר יותר.</div>
        ) : loading ? (
          <div className="py-12 text-center text-sm font-semibold text-gray-500 dark:text-gray-400">טוען את הדוח…</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400 bg-gray-50/50 dark:bg-gray-900/30 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700">
            <p className="font-bold">לא נמצאו שורות התואמות לחיפוש ולסינון.</p>
            {(search || chips.length > 0) && <button onClick={clearAll} className="mt-2 text-sm font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">נקה חיפוש וסינון</button>}
          </div>
        ) : (
          <>
            <p data-testid="report-summary" className="mb-3 text-xs font-semibold text-gray-500 dark:text-gray-400">
              {filtered.length} שורות · {delivered} סופקו · {late} באיחור צפוי · סכום <Ltr>{money(filtered.reduce((s, r) => s + r.amount, 0))}</Ltr>
              <span className="text-gray-400 dark:text-gray-500"> · ממוין לפי תאריך יצירה, מהחדש לישן</span>
            </p>
            <ReportTable rows={paged} />
            <ReportCards rows={paged} />
            <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} onChange={goToPage} unit="שורות" />
          </>
        )}
      </div>
    </ToolPage>
  );
}

