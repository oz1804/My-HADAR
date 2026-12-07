import { useEffect, useState } from 'react';
import data from '../../data/data.json';
import { userDisplayName } from '../../utils/approvalEngine';
import { getStagingMonitor } from '../../services/stagingMonitorService';
import { formatDateTime } from '../Requisitions/requisitionUi';
import { StatusBadge, Icon } from '../Requisitions/RequisitionUiParts';

// ==========================================
// מעקב העברה ל-EBS (לתמיכה, קריאה בלבד): מה בטבלת ה-staging דורש תשומת לב.
// נשאר גם בגרסה הסופית, כשהקונקרנט רץ ב-EBS (בדמו: מהדרישות שבדפדפן; מול ה-API: מטבלאות ה-staging)
// ==========================================
const userName = (id) => userDisplayName(data.users.find(u => String(u.id) === String(id))) || '—';
const th = 'px-3 py-2.5 text-start whitespace-nowrap';
const td = 'px-3 py-2.5 text-gray-700 dark:text-gray-300';

const ago = (minutes) => {
  if (minutes == null) return '—';
  if (minutes < 1) return 'עכשיו';
  if (minutes < 60) return `לפני ${minutes} דק'`;
  const h = Math.floor(minutes / 60);
  return h < 48 ? `לפני ${h} שע'` : `לפני ${Math.floor(h / 24)} ימים`;
};

function Counter({ label, value, tone, testId }) {
  const tones = {
    red: 'bg-red-50 text-red-700 border-red-100 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800/50',
    orange: 'bg-orange-50 text-orange-700 border-orange-100 dark:bg-orange-900/20 dark:text-orange-300 dark:border-orange-800/50',
    rose: 'bg-rose-50 text-rose-700 border-rose-100 dark:bg-rose-900/20 dark:text-rose-300 dark:border-rose-800/50',
    gray: 'bg-gray-50 text-gray-700 border-gray-100 dark:bg-gray-900/40 dark:text-gray-200 dark:border-gray-700'
  };
  return (
    <div data-testid={testId} className={`p-3 rounded-2xl border ${value > 0 ? tones[tone] : tones.gray}`}>
      <div className="text-2xl font-black">{value}</div>
      <div className="text-xs font-bold">{label}</div>
    </div>
  );
}

function Rows({ title, rows, empty, testId, columns }) {
  return (
    <div>
      <h3 className="text-sm font-black text-gray-900 dark:text-white mb-2">{title} <span className="text-gray-400 font-bold">({rows.length})</span></h3>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400 py-2">{empty}</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-gray-700">
          <table className="w-full text-sm" data-testid={testId}>
            <thead className="bg-gray-50 dark:bg-gray-900/50 text-xs font-bold text-gray-500 dark:text-gray-400">
              <tr>{columns.map(c => <th key={c.label} className={th}>{c.label}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {rows.map(r => <tr key={r.id}>{columns.map(c => <td key={c.label} className={`${td} ${c.className || ''}`}>{c.render(r)}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const C = {
  hadar: { label: 'מספר הד״ר', className: 'font-mono font-bold whitespace-nowrap', render: r => <span dir="ltr">{r.hadarNumber}</span> },
  erp: { label: 'ERP', className: 'font-mono', render: r => r.erpNumber || '—' },
  desc: { label: 'תיאור', render: r => r.description || '—' },
  creator: { label: 'יוצר', className: 'whitespace-nowrap', render: r => userName(r.creatorId) },
  since: { label: 'מאז', className: 'whitespace-nowrap text-xs', render: r => <span title={r.since ? formatDateTime(r.since) : ''}>{ago(r.minutes)}</span> },
  attempts: { label: 'ניסיונות', className: 'whitespace-nowrap', render: r => `${r.approvalAttempts} מתוך ${r.maxApprovalAttempts}` },
  error: { label: 'השגיאה האחרונה', className: 'text-xs', render: r => (r.lastError ? <span dir="ltr" className="font-mono break-all">{r.lastError.code}: {r.lastError.message}</span> : '—') },
  importError: { label: 'שגיאה', className: 'text-xs', render: r => (r.lastError ? <>{r.lastError.message}{r.lastError.count > 1 ? <span className="text-gray-400"> (+{r.lastError.count - 1})</span> : null}</> : '—') },
  request: { label: 'Request', className: 'font-mono text-xs', render: r => r.requestId || '—' },
  status: { label: 'סטטוס', render: r => <StatusBadge status={r.status} /> }
};

export default function StagingMonitorPanel({ requisitions }) {
  const [state, setState] = useState({ monitor: null, error: null, source: null, tick: 0 });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getStagingMonitor({ requisitions })
      .then(monitor => { if (!cancelled) setState({ monitor, error: null, source: requisitions, tick }); })
      .catch(error => { if (!cancelled) setState(s => ({ ...s, error })); });
    return () => { cancelled = true; };
  }, [requisitions, tick]);

  const { monitor, error } = state;
  const loading = !error && (!monitor || state.source !== requisitions || state.tick !== tick);

  return (
    <div className="space-y-6" data-testid="staging-monitor">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-sm text-gray-600 dark:text-gray-300 max-w-3xl leading-relaxed">
          מה בטבלת ה-staging דורש טיפול: דרישות שלא נוצרו ב-EBS, דרישות שנוצרו והסבב שלהן לא הופעל, ודרישות שנתקעו בתור
          {monitor ? ` (יותר מ-${monitor.stuckMinutes} דקות ב"נקלט" או ב"בעיבוד" - סימן שהקונקרנט לא רץ)` : ''}.
        </p>
        <button type="button" onClick={() => setTick(t => t + 1)} className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-bold bg-gray-100 hover:bg-gray-200 dark:bg-gray-700/60 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 cursor-pointer">
          <Icon name="clock" className="w-4 h-4" />
          רענון
        </button>
      </div>

      {error ? (
        <p className="text-sm font-bold text-red-600">לא ניתן לטעון את המעקב: {error.message}</p>
      ) : loading && !monitor ? (
        <p className="text-sm font-bold text-gray-500 py-6 text-center">טוען…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Counter label="לטיפול התמיכה" value={monitor.counts.support} tone="red" testId="count-support" />
            <Counter label="הסבב לא הופעל (בניסיונות)" value={monitor.counts.approvalPending} tone="orange" testId="count-approval" />
            <Counter label="שגיאה ביצירה" value={monitor.counts.errors} tone="rose" testId="count-errors" />
            <Counter label="תקועות בתור" value={monitor.counts.stuck} tone="red" testId="count-stuck" />
          </div>

          <Rows title="לטיפול התמיכה" rows={monitor.support} empty="אין דרישות שהועברו לתמיכה." testId="monitor-support"
            columns={[C.hadar, C.erp, C.desc, C.creator, C.attempts, C.error, C.since]} />
          <Rows title="תקועות בתור" rows={monitor.stuck} empty="אין דרישות שנתקעו ב&quot;נקלט&quot; או ב&quot;בעיבוד&quot;." testId="monitor-stuck"
            columns={[C.hadar, C.desc, C.creator, C.status, C.request, C.since]} />
          <Rows title="נוצרו והסבב לא הופעל - הקונקרנט עוד מנסה" rows={monitor.approvalPending} empty="אין." testId="monitor-approval"
            columns={[C.hadar, C.erp, C.desc, C.creator, C.attempts, C.error, C.since]} />
          <Rows title="שגיאה ביצירה - ממתינות לתיקון של המשתמש" rows={monitor.errors} empty="אין." testId="monitor-errors"
            columns={[C.hadar, C.desc, C.creator, C.importError, C.since]} />
        </>
      )}
    </div>
  );
}
