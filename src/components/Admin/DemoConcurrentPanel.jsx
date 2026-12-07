import { useState } from 'react';
import data from '../../data/data.json';
import { userDisplayName } from '../../utils/approvalEngine';
import { LIFECYCLE, OUTCOMES, MAX_APPROVAL_ATTEMPTS, approvalAttemptsOf, canRetryApproval, needsSupport } from '../../utils/requisitionLifecycle';
import { hadarLabel, erpNumberOf } from '../../utils/requisitionNumbers';
import { formatDateTime } from '../Requisitions/requisitionUi';
import { Icon } from '../Requisitions/RequisitionUiParts';

// ==========================================
// קונקרנט (דמו): בפועל תוכנית ב-EBS שקוראת את טבלת ה-staging, יוצרת את הדרישות (Requisition Import)
// ומפעילה את הסבב. כאן אפשר להריץ אותה ידנית ולבחור תוצאה לכל דרישה, כדי להציג את כל הסטטוסים.
// הריצה האוטומטית (ברירת מחדל) תמיד מצליחה ולא מנסה שוב להפעיל סבב.
// ==========================================
const userName = (id) => userDisplayName(data.users.find(u => String(u.id) === String(id))) || '—';

const QUEUE_OPTIONS = [
  { value: OUTCOMES.SUCCESS, label: 'נוצרה והסבב הופעל' },
  { value: OUTCOMES.ERROR, label: 'שגיאה (לא נוצרה)' },
  { value: OUTCOMES.APPROVAL_FAIL, label: 'נוצרה, הסבב לא הופעל' }
];
const RETRY_OPTIONS = [
  { value: OUTCOMES.SUCCESS, label: 'הסבב הופעל' },
  { value: OUTCOMES.APPROVAL_FAIL, label: 'נכשל שוב' }
];

const th = 'px-3 py-2.5 text-start whitespace-nowrap';
const td = 'px-3 py-2.5 text-gray-700 dark:text-gray-300';
const selectCls = 'p-2 text-sm rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white outline-none focus:border-blue-500';

function Section({ title, count, children, empty }) {
  return (
    <div>
      <h3 className="text-sm font-black text-gray-900 dark:text-white mb-2">{title} <span className="text-gray-400 font-bold">({count})</span></h3>
      {count === 0
        ? <p className="text-sm text-gray-500 dark:text-gray-400 py-3">{empty}</p>
        : <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-gray-700">{children}</div>}
    </div>
  );
}

export default function DemoConcurrentPanel({ requisitions, settings, onChangeSettings, onRun }) {
  const [outcomes, setOutcomes] = useState({});
  const [approvalOutcomes, setApprovalOutcomes] = useState({});
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState(null);

  const queued = requisitions.filter(r => r.status === LIFECYCLE.RECEIVED);
  const processing = requisitions.filter(r => r.status === LIFECYCLE.PROCESSING);
  const retryable = requisitions.filter(canRetryApproval);
  const support = requisitions.filter(needsSupport);
  const nothingToDo = queued.length === 0 && retryable.length === 0;

  const run = () => {
    setRunning(true);
    setSummary(null);
    onRun({ outcomes, approvalOutcomes }).then(s => {
      setRunning(false);
      setSummary(s);
      setOutcomes({});
      setApprovalOutcomes({});
    });
  };

  return (
    <div className="space-y-6" data-testid="demo-concurrent">
      <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-900/40 border border-gray-100 dark:border-gray-700 text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
        בדמו אין קונקרנט אמיתי. כאן מריצים אותו: הוא לוקח את כל הדרישות ב"נקלט" (הן עוברות ל"בעיבוד"), ואחרי רגע מסיים כל אחת לפי התוצאה שנבחרה.
        באותה ריצה הוא מנסה שוב להפעיל סבב לדרישות שנוצרו והסבב שלהן לא הופעל, עד {MAX_APPROVAL_ATTEMPTS} ניסיונות. אחרי זה הן עוברות לטיפול התמיכה.
      </div>

      {/* --- ריצה אוטומטית --- */}
      <div className="flex flex-wrap items-center gap-4 p-4 rounded-2xl border border-gray-100 dark:border-gray-700">
        <label className="flex items-center gap-2 text-sm font-bold text-gray-800 dark:text-gray-200 cursor-pointer">
          <input type="checkbox" checked={!!settings.auto} onChange={(e) => onChangeSettings({ auto: e.target.checked })} className="w-4 h-4 accent-blue-600" aria-label="ריצה אוטומטית" />
          ריצה אוטומטית אחרי כל שליחה (תמיד בהצלחה)
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          כעבור
          <input
            type="number" min={0} max={120} value={settings.delaySec}
            onChange={(e) => onChangeSettings({ delaySec: Math.max(0, Math.min(120, Number(e.target.value) || 0)) })}
            disabled={!settings.auto} aria-label="שניות עד הריצה האוטומטית"
            className={`${selectCls} w-20 disabled:opacity-50`}
          />
          שניות
        </label>
        <span className="text-xs text-gray-500 dark:text-gray-400">כדי להציג שגיאות - כבה את הריצה האוטומטית, שלח דרישה ובחר כאן את התוצאה.</span>
      </div>

      <Section title="ממתינות בתור (נקלט)" count={queued.length} empty="אין דרישות שממתינות ליצירה ב-ERP.">
        <table className="w-full text-sm" data-testid="queue-table">
          <thead className="bg-gray-50 dark:bg-gray-900/50 text-xs font-bold text-gray-500 dark:text-gray-400">
            <tr><th className={th}>מספר הד״ר</th><th className={th}>תיאור</th><th className={th}>יוצר</th><th className={th}>נשלחה</th><th className={th}>תוצאה בריצה הבאה</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {queued.map(r => (
              <tr key={r.id}>
                <td className={`${td} font-mono font-bold whitespace-nowrap`}><span dir="ltr">{hadarLabel(r)}</span></td>
                <td className={td}>{r.description || '—'}</td>
                <td className={`${td} whitespace-nowrap`}>{userName(r.creatorId)}</td>
                <td className={`${td} whitespace-nowrap text-xs`}>{formatDateTime(r.staging?.submittedAt)}</td>
                <td className={td}>
                  <select value={outcomes[r.id] || OUTCOMES.SUCCESS} onChange={(e) => setOutcomes(o => ({ ...o, [r.id]: e.target.value }))} className={selectCls} aria-label={`תוצאה עבור ${hadarLabel(r)}`}>
                    {QUEUE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="נוצרו והסבב לא הופעל - ניסיון חוזר" count={retryable.length} empty="אין דרישות שממתינות לניסיון חוזר להפעלת הסבב.">
        <table className="w-full text-sm" data-testid="retry-table">
          <thead className="bg-gray-50 dark:bg-gray-900/50 text-xs font-bold text-gray-500 dark:text-gray-400">
            <tr><th className={th}>מספר הד״ר</th><th className={th}>ERP</th><th className={th}>תיאור</th><th className={th}>ניסיונות</th><th className={th}>תוצאה בריצה הבאה</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {retryable.map(r => (
              <tr key={r.id}>
                <td className={`${td} font-mono font-bold whitespace-nowrap`}><span dir="ltr">{hadarLabel(r)}</span></td>
                <td className={`${td} font-mono`}>{erpNumberOf(r)}</td>
                <td className={td}>{r.description || '—'}</td>
                <td className={`${td} whitespace-nowrap`}>{approvalAttemptsOf(r)} מתוך {MAX_APPROVAL_ATTEMPTS}</td>
                <td className={td}>
                  <select value={approvalOutcomes[r.id] || OUTCOMES.SUCCESS} onChange={(e) => setApprovalOutcomes(o => ({ ...o, [r.id]: e.target.value }))} className={selectCls} aria-label={`ניסיון חוזר עבור ${hadarLabel(r)}`}>
                    {RETRY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button" onClick={run} disabled={running || nothingToDo}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Icon name="clock" className="w-4 h-4" />
          {running ? 'הקונקרנט רץ…' : 'הרץ את הקונקרנט'}
        </button>
        {processing.length > 0 && <span className="text-sm text-indigo-700 dark:text-indigo-300 font-semibold">בעיבוד עכשיו: {processing.length}</span>}
        {summary && (
          <p data-testid="concurrent-summary" className="text-sm font-semibold text-gray-700 dark:text-gray-200">
            Request <span className="font-mono">{summary.requestId}</span>: נלקחו {summary.taken} ·
            {' '}נוצרו והסבב הופעל {summary.created} · שגיאות {summary.errors} · הסבב לא הופעל {summary.approvalFailed}
            {summary.approvalRetried > 0 && <> · ניסיונות חוזרים {summary.approvalRetried} (הצליחו {summary.approvalStarted})</>}
          </p>
        )}
      </div>

      <p className="text-xs text-gray-500 dark:text-gray-400">דרישות שהגיעו לתמיכה, ודרישות שנתקעו בתור, מוצגות בלשונית "מעקב העברה ל-EBS" (היא נשארת גם בגרסה הסופית).{support.length > 0 ? ` כרגע: ${support.length} לטיפול התמיכה.` : ''}</p>
    </div>
  );
}
