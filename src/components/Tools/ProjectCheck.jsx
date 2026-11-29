import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import data from '../../data/data.json';
import { searchProjects, getProjectCheck } from '../../services/projectCheckService';
import { isLive } from '../../services/apiConfig';
import { ToolPage, SearchBox, Section, Tile, Badge, ValidityBadge, Ltr } from './toolsUi';
import { formatDay, money } from './toolsFormat';

// ==========================================
// בדיקת פרויקטים - בנוי כמו סטטוס פריט ב-ERP:
// שורת חיפוש עם הצעות (הפרויקטים בארגון המלאי של המשתמש ראשונים), וטבלה עם הפרויקט,
// ארגוני המלאי, האם פעיל, תאריך התחלה ותאריך סיום. "פרטים" בכל שורה פותח משימות, תקציב ו-Primary Planner
// globalOrg: ארגון המלאי של המשתמש
// ==========================================
const ACTIVE = {
  ACTIVE: { label: 'פעיל', tone: 'green' },
  EXPIRED: { label: 'לא פעיל', tone: 'red' },
  FUTURE: { label: 'עוד לא פעיל', tone: 'amber' }
};
const SUGGEST_LIMIT = 8;

const Chevron = ({ open }) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
  </svg>
);

// משימות, תקציב, Primary Planner וסוגי הוצאה - נטען כשפותחים "פרטים"
function ProjectDetails({ detail }) {
  if (!detail) return <p className="text-sm text-gray-500 dark:text-gray-400">טוען פרטים...</p>;
  return (
    <div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Tile label="Primary Planner">{detail.primaryPlanner ? detail.primaryPlanner.name : 'לא הוגדר'}</Tile>
        <Tile label="יתרה זמינה בכל המשימות">{detail.totals ? money(detail.totals.availableAmount) : 'אין תקציב'}</Tile>
      </div>

      <Section title="משימות" aside={`${detail.tasks.length} משימות`}>
        {detail.tasks.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">לא הוגדרו משימות לפרויקט.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-gray-900/50 text-xs font-bold text-gray-500 dark:text-gray-400">
                <tr>
                  <th className="px-4 py-3 text-start whitespace-nowrap">מספר משימה</th>
                  <th className="px-4 py-3 text-start whitespace-nowrap">שם המשימה</th>
                  <th className="px-4 py-3 text-start whitespace-nowrap">תאריך סיום</th>
                  <th className="px-3 py-3 text-end whitespace-nowrap">תקציב</th>
                  <th className="px-3 py-3 text-end whitespace-nowrap">ביצוע והתחייבויות</th>
                  <th className="px-3 py-3 text-end whitespace-nowrap">שריונים</th>
                  <th className="px-3 py-3 text-end whitespace-nowrap">יתרה זמינה</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 text-gray-700 dark:text-gray-300">
                {detail.tasks.map(t => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-mono font-bold text-gray-900 dark:text-white whitespace-nowrap"><Ltr>{t.taskCode}</Ltr></td>
                    <td className="px-4 py-3 min-w-[10rem]">{t.taskName}</td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                      {t.endDate ? formatDay(t.endDate) : 'ללא'}
                      {t.status !== 'ACTIVE' && <span className="ms-2"><ValidityBadge status={t.status} /></span>}
                    </td>
                    {t.budget ? (
                      <>
                        <td className="px-3 py-3 text-end whitespace-nowrap tabular-nums">{money(t.budget.budgetAmount)}</td>
                        <td className="px-3 py-3 text-end whitespace-nowrap tabular-nums">{money(t.budget.consumedAmount)}</td>
                        <td className="px-3 py-3 text-end whitespace-nowrap tabular-nums">{money(t.budget.reservedAmount)}</td>
                        <td className={`px-3 py-3 text-end whitespace-nowrap tabular-nums font-bold ${t.budget.availableAmount > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>{money(t.budget.availableAmount)}</td>
                      </>
                    ) : (
                      <td colSpan={4} className="px-3 py-3 text-end text-gray-500 dark:text-gray-400">לא הוגדר תקציב</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="סוגי הוצאה מותרים" aside={`${detail.expenditureTypes.length} סוגים`}>
        <div className="flex flex-wrap gap-2">
          {detail.expenditureTypes.map(et => (
            <Badge key={et.id} tone={et.status === 'ACTIVE' ? 'gray' : 'red'} className="text-xs! px-2.5! py-1!">
              <Ltr className="font-mono">{et.code}</Ltr> - {et.name}{et.status !== 'ACTIVE' ? ' · לא בתוקף' : ''}
            </Badge>
          ))}
        </div>
      </Section>
    </div>
  );
}

export default function ProjectCheck({ globalOrg, initialProjectId = null, onBack }) {
  const listId = useId();
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [suggestions, setSuggestions] = useState([]);
  const [results, setResults] = useState(null);       // null = עוד לא חיפשו
  const [resultsFor, setResultsFor] = useState('');   // הטקסט שהטבלה מציגה עבורו
  const [expanded, setExpanded] = useState({});       // מזהה פרויקט -> פתוח
  const [details, setDetails] = useState({});         // מזהה פרויקט -> פרטים שנטענו

  const userOrg = useMemo(() => (data.inventoryOrganizations || []).find(o => String(o.id) === String(globalOrg)), [globalOrg]);
  const orgLabel = userOrg ? `${userOrg.code} - ${userOrg.name}` : '';

  // הצעות: בלי טקסט - הפרויקטים בארגון המשתמש; עם טקסט - כל ההתאמות, הארגון של המשתמש ראשון
  useEffect(() => {
    let cancelled = false;
    searchProjects(query, { orgId: globalOrg ?? null, limit: SUGGEST_LIMIT })
      .then(list => { if (!cancelled) setSuggestions(list || []); }, () => { if (!cancelled) setSuggestions([]); });
    return () => { cancelled = true; };
  }, [query, globalOrg]);

  // פתיחה עם פרויקט מסוים (ניווט ממסך אחר)
  useEffect(() => {
    if (initialProjectId == null) return undefined;
    let cancelled = false;
    searchProjects('', { orgId: null }).then(list => {
      const p = (list || []).find(x => String(x.id) === String(initialProjectId));
      if (!cancelled && p) { setResults([p]); setResultsFor(p.projectCode); }
    }, () => {});
    return () => { cancelled = true; };
  }, [initialProjectId]);

  useEffect(() => { if (initialProjectId == null) inputRef.current?.focus(); }, [initialProjectId]);

  const choose = (p) => {
    setResults([p]);
    setResultsFor(p.projectCode);
    setQuery(p.projectCode);
    setIsOpen(false);
    setHighlight(-1);
  };

  // Enter בלי בחירה: כל הפרויקטים שמתאימים לטקסט
  const searchAll = () => {
    const q = query.trim();
    setIsOpen(false);
    setHighlight(-1);
    searchProjects(q, { orgId: globalOrg ?? null })
      .then(list => { setResults(list || []); setResultsFor(q); }, () => { setResults([]); setResultsFor(q); });
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIsOpen(true); setHighlight(h => Math.min(h + 1, suggestions.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHighlight(h => Math.max(h - 1, -1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (isOpen && suggestions[highlight]) choose(suggestions[highlight]); else searchAll(); }
    else if (e.key === 'Escape') { setIsOpen(false); setHighlight(-1); }
  };

  const toggle = (id) => {
    setExpanded(m => ({ ...m, [id]: !m[id] }));
    if (!details[id]) getProjectCheck(id).then(d => setDetails(m => ({ ...m, [id]: d })), () => {});
  };

  const activeId = isOpen && suggestions[highlight] ? `${listId}-opt-${suggestions[highlight].id}` : undefined;

  return (
    <ToolPage icon="budget" title="בדיקת פרויקטים" subtitle="תוקף הפרויקט וארגוני המלאי שהוא מוגדר בהם. בפרטים: משימות, תקציב ו-Primary Planner." onBack={onBack} demo={!isLive('projectCheck')}>
      <div className="relative max-w-2xl">
        <div onFocus={() => setIsOpen(true)} onBlur={() => setIsOpen(false)}>
          <SearchBox
            inputRef={inputRef}
            value={query}
            onChange={(v) => { setQuery(v); setIsOpen(true); setHighlight(-1); }}
            placeholder="חיפוש לפי מספר או שם פרויקט"
            ariaLabel="חיפוש פרויקט"
            onKeyDown={onKeyDown}
            combobox={{ listId, expanded: isOpen, activeId }}
          />
        </div>
        {isOpen && (
          <div className="absolute z-30 top-full mt-2 w-full rounded-2xl border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-lg overflow-hidden">
            <div className="px-4 py-2 text-[11px] font-bold text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-900/50 border-b border-gray-100 dark:border-gray-700">
              {query.trim() ? 'פרויקטים שמתאימים לחיפוש' : (userOrg ? `פרויקטים בארגון המלאי שלך · ${orgLabel}` : 'פרויקטים')}
            </div>
            <ul id={listId} role="listbox" aria-label="הצעות לפרויקטים" className="max-h-72 overflow-auto divide-y divide-gray-100 dark:divide-gray-700">
              {suggestions.length === 0 && (
                <li className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400">{query.trim() ? 'לא נמצא פרויקט מתאים.' : 'אין פרויקטים בארגון המלאי שלך.'}</li>
              )}
              {suggestions.map((p, idx) => (
                <li
                  key={p.id}
                  id={`${listId}-opt-${p.id}`}
                  role="option"
                  aria-selected={idx === highlight}
                  onMouseDown={(e) => { e.preventDefault(); choose(p); }}
                  onMouseEnter={() => setHighlight(idx)}
                  className={`px-4 py-2.5 cursor-pointer flex items-center justify-between gap-3 ${idx === highlight ? 'bg-blue-50 dark:bg-blue-900/30' : 'hover:bg-gray-50 dark:hover:bg-gray-700/40'}`}
                >
                  <span className="min-w-0">
                    <Ltr className="font-mono font-bold text-sm text-gray-900 dark:text-white">{p.projectCode}</Ltr>
                    <span className="block text-sm text-gray-600 dark:text-gray-300 truncate">{p.projectName}</span>
                  </span>
                  <span className="shrink-0 flex flex-col items-end gap-1">
                    {p.inOrg && query.trim() && <Badge tone="blue">בארגון שלך</Badge>}
                    <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">סיום: {p.endDate ? formatDay(p.endDate) : 'ללא'}</span>
                  </span>
                </li>
              ))}
            </ul>
            {query.trim() && (
              <button type="button" onMouseDown={(e) => { e.preventDefault(); searchAll(); }} className="w-full text-start px-4 py-2.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 border-t border-gray-100 dark:border-gray-700 cursor-pointer">
                הצג בטבלה את כל הפרויקטים שמתאימים לחיפוש · Enter
              </button>
            )}
          </div>
        )}
      </div>

      {results === null ? (
        <div className="mt-6 min-h-[200px] flex items-center justify-center rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 text-sm text-gray-500 dark:text-gray-400 p-6 text-center">
          {userOrg ? 'הקלד מספר או שם פרויקט, או בחר מהפרויקטים שמוגדרים בארגון המלאי שלך.' : 'הקלד מספר או שם פרויקט.'}
        </div>
      ) : (
        <Section title="פרויקטים" aside={resultsFor ? `${results.length} תוצאות עבור "${resultsFor}"` : `${results.length} פרויקטים`}>
          {results.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">לא נמצא פרויקט מתאים לחיפוש.</p>
          ) : (
            <>
            {/* נייד: כרטיס לכל פרויקט */}
            <ul className="md:hidden space-y-3" aria-label="תוצאות בדיקת פרויקטים (נייד)">
              {results.map(p => {
                const open = !!expanded[p.id];
                const notInOrg = userOrg && !p.orgs.some(o => String(o.id) === String(userOrg.id));
                return (
                  <li key={p.id} className="rounded-2xl border border-gray-100 dark:border-gray-700 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Ltr className="font-mono font-bold text-gray-900 dark:text-white">{p.projectCode}</Ltr>
                        <span className="block text-sm text-gray-600 dark:text-gray-300">{p.projectName}</span>
                      </div>
                      <Badge tone={ACTIVE[p.status]?.tone}>{ACTIVE[p.status]?.label}</Badge>
                    </div>
                    {notInOrg && <span className="block text-xs font-semibold text-amber-700 dark:text-amber-300 mt-1">לא מוגדר בארגון המלאי שלך</span>}
                    <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                      <div><span className="block text-[11px] font-bold text-gray-500 dark:text-gray-400">תאריך התחלה</span><span className="tabular-nums text-gray-800 dark:text-gray-200">{p.startDate ? formatDay(p.startDate) : 'ללא'}</span></div>
                      <div><span className="block text-[11px] font-bold text-gray-500 dark:text-gray-400">תאריך סיום</span><span className="tabular-nums text-gray-800 dark:text-gray-200">{p.endDate ? formatDay(p.endDate) : 'ללא'}</span></div>
                    </div>
                    <div className="mt-3">
                      <span className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 mb-1">ארגוני מלאי</span>
                      <div className="flex flex-wrap gap-1.5">
                        {p.orgs.map(o => {
                          const mine = userOrg && String(o.id) === String(userOrg.id);
                          return <Badge key={o.id} tone={mine ? 'blue' : 'gray'}><Ltr>{o.code}</Ltr> - {o.name}{mine ? ' · שלך' : ''}</Badge>;
                        })}
                      </div>
                    </div>
                    <button type="button" onClick={() => toggle(p.id)} aria-expanded={open} className="mt-3 w-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-bold text-gray-700 dark:text-gray-200 hover:border-blue-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer">
                      {open ? 'הסתר פרטים' : 'פרטים: משימות ותקציב'} <Chevron open={open} />
                    </button>
                    {open && <div className="mt-3"><ProjectDetails detail={details[p.id]} /></div>}
                  </li>
                );
              })}
            </ul>
            <div className="hidden md:block relative overflow-x-auto rounded-2xl border border-gray-100 dark:border-gray-700">
              <table className="w-full text-sm" aria-label="תוצאות בדיקת פרויקטים">
                <thead className="bg-gray-50 dark:bg-gray-900/50 text-xs font-bold text-gray-500 dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-3 text-start whitespace-nowrap">פרויקט</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">ארגוני מלאי</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">פעיל</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">תאריך התחלה</th>
                    <th className="px-4 py-3 text-start whitespace-nowrap">תאריך סיום</th>
                    <th className="px-4 py-3"><span className="sr-only">פרטים</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700 text-gray-700 dark:text-gray-300">
                  {results.map(p => {
                    const open = !!expanded[p.id];
                    const notInOrg = userOrg && !p.orgs.some(o => String(o.id) === String(userOrg.id));
                    return (
                      <Fragment key={p.id}>
                        <tr className={open ? 'bg-gray-50/60 dark:bg-gray-900/30' : ''}>
                          <td className="px-4 py-3 min-w-[12rem]">
                            <Ltr className="font-mono font-bold text-gray-900 dark:text-white">{p.projectCode}</Ltr>
                            <span className="block text-gray-600 dark:text-gray-300">{p.projectName}</span>
                            {notInOrg && <span className="block text-xs font-semibold text-amber-700 dark:text-amber-300 mt-0.5">לא מוגדר בארגון המלאי שלך</span>}
                          </td>
                          <td className="px-4 py-3 min-w-[11rem]">
                            <div className="flex flex-wrap gap-1.5">
                              {p.orgs.map(o => {
                                const mine = userOrg && String(o.id) === String(userOrg.id);
                                return <Badge key={o.id} tone={mine ? 'blue' : 'gray'}><Ltr>{o.code}</Ltr> - {o.name}{mine ? ' · שלך' : ''}</Badge>;
                              })}
                            </div>
                          </td>
                          <td className="px-4 py-3"><Badge tone={ACTIVE[p.status]?.tone}>{ACTIVE[p.status]?.label}</Badge></td>
                          <td className="px-4 py-3 whitespace-nowrap tabular-nums">{p.startDate ? formatDay(p.startDate) : 'ללא'}</td>
                          <td className="px-4 py-3 whitespace-nowrap tabular-nums">{p.endDate ? formatDay(p.endDate) : 'ללא'}</td>
                          <td className="px-4 py-3 text-end">
                            <button type="button" onClick={() => toggle(p.id)} aria-expanded={open} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-bold text-gray-700 dark:text-gray-200 hover:border-blue-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer whitespace-nowrap">
                              פרטים <Chevron open={open} />
                            </button>
                          </td>
                        </tr>
                        {open && (
                          <tr className="bg-gray-50/60 dark:bg-gray-900/30">
                            <td colSpan={6} className="px-4 pb-5 pt-1" data-testid={`project-details-${p.id}`}>
                              <ProjectDetails detail={details[p.id]} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </Section>
      )}
    </ToolPage>
  );
}
