import { useState, useEffect, useMemo } from 'react';
import data from '../../data/data.json';
import { getApprovalConfig } from '../../services/approvalConfigService';
import { buildApprovalList, isUserActive, leftOrgText, userDisplayName } from '../../utils/approvalEngine';
import { runScreen, hasBlocking } from '../../utils/validationEngine';
import { routingContext } from '../../utils/validationScreens';
import { useValidationRules } from '../../hooks/validationRulesContext';
import ValidationSummary from '../Validation/ValidationSummary';
import { loadCartRouting, saveCartRouting, clearCartRouting } from '../../utils/cartRouting';
import { requisitionBuyerId } from '../../utils/requisitionBuyer';
import { approversForStaging, isDefaultSource, requestersOf } from '../../utils/approverList';

// ==========================================
// סבב המאשרים (הסבב עצמו נקבע ב-EBS לפי ה-AME):
// 1. "מאשרים מהד"ר" - לפי המזמין (לא לפי היוצר): הרשימה המועדפת שלו, ואם אין - הממונה הישיר שלו.
//    כשבשורות כמה מזמינים - המאשרים של כולם לפי סדר הופעת המזמינים, ומאשר שמופיע פעמיים נכנס פעם אחת
//    (אפיון, סעיפים 3.4 ו-7.1). אפשר להסיר, לגרור ולהוסיף.
//    מי שהוסר נעלם מהרשימה; בהודעת הדרישה הוא נשלח עם "הוסר = TRUE" (approversForStaging).
//    מי שנוסף נכנס אחרי המאשרים מהד"ר ולפני קבוצות האישור.
// 2. "הסבב דורש אישור של הקבוצות הבאות" - קבוצות האישור (שיקוף של ה-AME) עם החברים, לקריאה בלבד,
//    והקניין של הדרישה (requisitionBuyerId).
// ==========================================

const MEMBERS_PAGE_SIZE = 5;

// התווית מעל השם, לפי מקור המאשר
const SOURCE_LABEL = { PREFERRED: 'מאשר מועדף', SUPERVISOR: 'ממונה ישיר', ADHOC: 'נוסף ידנית' };

const userById = (id) => data.users.find(x => String(x.id) === String(id));
const firstName = (id) => { const u = userById(id); return u ? userDisplayName(u) : ''; };

// forRequester: המזמין שבזכותו המאשר נכנס (מאשר מועדף / ממונה ישיר שלו)
const userStep = (u, source, title, forRequester = null) => ({
  id: `${source.toLowerCase()}-${u.id}-${Math.random().toString(36).slice(2, 8)}`,
  kind: 'USER',
  source,
  userId: u.id,
  title,
  name: userDisplayName(u),
  role: u.job || 'צוות ארגוני',
  status: 'pending',
  ...(forRequester != null ? { forRequester } : {})
});
const DEFAULT_TITLE = { PREFERRED: 'אישור מועדף', SUPERVISOR: 'אישור ממונה ישיר', ADHOC: 'מאשר נוסף' };

// סיבת הכניסה של קבוצה לסבב: "שורות 1, 3 · אוגר זיכרון" / שם החוק לחוק ברמת הכותרת
const reasonText = (r) => {
  const lines = r.lineNumbers?.length ? `${r.lineNumbers.length > 1 ? 'שורות' : 'שורה'} ${[...r.lineNumbers].sort((a, b) => a - b).join(', ')}` : '';
  return [lines, r.detail || (!lines ? r.ruleName : '')].filter(Boolean).join(' · ');
};

const ErrorBox = ({ title, messages }) => (
  <div role="alert" className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 shrink-0 mt-0.5"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" /></svg>
    <div className="space-y-1 min-w-0">
      {title && <div className="font-black">{title}</div>}
      {messages.map((m, i) => <div key={i} className="font-medium">{m}</div>)}
    </div>
  </div>
);

const LockIcon = ({ className = 'w-5 h-5' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={className} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" /></svg>
);

// מאשר שלא נכנס לסבב כי עזב את הארגון - מוצג למבקש למידע
const skippedEntry = (user, why) => ({ userId: user.id, name: userDisplayName(user), why, leftText: leftOrgText(user) });

// ברירת המחדל: רשימת המאשרים המועדפת של המשתמש, ואם אין - הממונה הישיר.
// עובד שעזב את הארגון לא נכנס לסבב: מחזיר { steps, skipped, source }
// ברירת המחדל של מזמין אחד: הרשימה המועדפת שלו, ואם אין (או שכל המאשרים בה עזבו) - הממונה הישיר שלו
const defaultsForRequester = (requesterId, storedPrefs) => {
  const steps = [];
  const skipped = [];
  const requester = userById(requesterId);
  const preferred = storedPrefs[requesterId]?.preferredApprovers || [];
  preferred.forEach(userId => {
    const u = userById(userId);
    if (u && !isUserActive(u)) skipped.push(skippedEntry(u, 'מאשר מועדף'));
    else if (u) steps.push(userStep(u, 'PREFERRED', DEFAULT_TITLE.PREFERRED, requesterId));
  });
  if (steps.length > 0) return { steps, skipped, source: 'PREFERRED' };
  const supervisor = requester ? data.users.find(u => u.id === requester.supervisor) : null;
  if (supervisor && !isUserActive(supervisor)) skipped.push(skippedEntry(supervisor, 'ממונה ישיר'));
  else if (supervisor) steps.push(userStep(supervisor, 'SUPERVISOR', DEFAULT_TITLE.SUPERVISOR, requesterId));
  return { steps, skipped, source: 'SUPERVISOR' };
};

// ברירת המחדל לכל המזמינים: { steps, skipped, byRequester: [{ requesterId, source }] }
const defaultSteps = (requesterIds) => {
  const storedPrefs = (() => {
    try { return JSON.parse(localStorage.getItem('appPreferences')) || {}; } catch { return {}; }
  })();
  const steps = [];
  const skipped = [];
  const byRequester = [];
  requesterIds.forEach(rid => {
    const d = defaultsForRequester(rid, storedPrefs);
    byRequester.push({ requesterId: rid, source: d.source });
    d.steps.forEach(st => { if (!steps.some(x => String(x.userId) === String(st.userId))) steps.push(st); });
    d.skipped.forEach(sk => { if (!skipped.some(x => String(x.userId) === String(sk.userId))) skipped.push(sk); });
  });
  return { steps, skipped, byRequester };
};

// סבב שנשמר לסל: המאשרים שהמבקש קבע, בסדר שקבע (משתמש שכבר לא קיים - לא נטען; מי שעזב את הארגון - לא נכנס)
const restoredSteps = (saved) => {
  const skipped = [];
  const steps = saved.steps.flatMap(s => {
    const u = data.users.find(x => String(x.id) === String(s.userId));
    if (!u) return [];
    if (!isUserActive(u)) { skipped.push(skippedEntry(u, 'מהסבב שנשמר בסל')); return []; }
    return [userStep(u, s.source, s.title || DEFAULT_TITLE[s.source] || DEFAULT_TITLE.ADHOC, s.forRequester ?? null)];
  });
  return { steps, skipped };
};

// חברי קבוצה בשורות (שם ותפקיד), 5 בכל עמוד. בקבוצה טורית - ממוספרים לפי סדר האישור
function GroupMembers({ memberIds = [], serial = false }) {
  const [page, setPage] = useState(0);
  const members = memberIds.map(id => data.users.find(u => String(u.id) === String(id))).filter(Boolean);
  if (members.length === 0) return null;
  const pageCount = Math.ceil(members.length / MEMBERS_PAGE_SIZE);
  const current = Math.min(page, pageCount - 1);
  const first = current * MEMBERS_PAGE_SIZE;
  const shown = members.slice(first, first + MEMBERS_PAGE_SIZE);
  return (
    <div className="mt-2" data-testid="group-members">
      <ul className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 divide-y divide-gray-100 dark:divide-gray-700/60">
        {shown.map((u, i) => (
          <li key={u.id} className="flex items-center gap-2 px-3 py-1.5" data-testid="group-member">
            {serial && <span className="w-4 text-[11px] font-black text-teal-600 dark:text-teal-400 text-center shrink-0" data-testid="member-order">{first + i + 1}</span>}
            <span className="w-6 h-6 rounded-full bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 text-[11px] font-black flex items-center justify-center shrink-0">{u.firstName?.charAt(0) || '?'}</span>
            <span className="text-sm font-bold text-gray-900 dark:text-white truncate">{userDisplayName(u)}</span>
            <span className="ms-auto text-xs text-gray-500 dark:text-gray-400 truncate">{u.job || ''}</span>
          </li>
        ))}
      </ul>
      {pageCount > 1 && (
        <nav aria-label="דפדוף בחברי הקבוצה" className="flex items-center gap-1 mt-1.5" data-testid="group-pager">
          <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 me-auto" data-testid="group-pager-info">
            מציג {first + 1}–{Math.min(first + MEMBERS_PAGE_SIZE, members.length)} מתוך {members.length}
          </span>
          <button type="button" onClick={() => setPage(Math.max(0, current - 1))} aria-disabled={current === 0} aria-label="הקודם"
            className={`w-6 h-6 rounded-md border flex items-center justify-center ${current === 0 ? 'border-gray-100 text-gray-300 dark:border-gray-800 dark:text-gray-600 cursor-default' : 'border-gray-300 text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700 cursor-pointer'}`}>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-3 h-3" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
          </button>
          {Array.from({ length: pageCount }, (_, i) => (
            <button key={i} type="button" onClick={() => setPage(i)} aria-current={i === current ? 'page' : undefined} aria-label={`עמוד ${i + 1}`}
              className={`min-w-6 h-6 px-1 rounded-md border text-[11px] font-black cursor-pointer ${i === current ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700'}`}>
              {i + 1}
            </button>
          ))}
          <button type="button" onClick={() => setPage(Math.min(pageCount - 1, current + 1))} aria-disabled={current === pageCount - 1} aria-label="הבא"
            className={`w-6 h-6 rounded-md border flex items-center justify-center ${current === pageCount - 1 ? 'border-gray-100 text-gray-300 dark:border-gray-800 dark:text-gray-600 cursor-default' : 'border-gray-300 text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700 cursor-pointer'}`}>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-3 h-3" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" /></svg>
          </button>
        </nav>
      )}
    </div>
  );
}

// מספר השלב על הציר
const StageDot = ({ n, tone }) => (
  <span className={`w-6 h-6 rounded-full border-2 bg-white dark:bg-gray-800 flex items-center justify-center text-[10px] font-black shrink-0 ${tone}`}>{n}</span>
);

export default function ApprovalRoutingDrawer({ isOpen, onClose, currentUser, lines, validationMessages = [], headerOrg, onSubmitApproval, onOpenPreferredApprovers }) {
  // המגירה מורכבת מחדש בכל פתיחה, ולכן המצב ההתחלתי מחושב פעם אחת כאן.
  // סבב שהמשתמש ערך נשמר לסל (localStorage) עד השליחה, ונטען במקום ברירת המחדל
  const [savedRouting] = useState(() => loadCartRouting(currentUser.id));
  const [requesterIds] = useState(() => requestersOf(lines, currentUser.id));
  const [defaults] = useState(() => defaultSteps(requesterIds));
  const onlyMe = requesterIds.length === 1 && String(requesterIds[0]) === String(currentUser.id);
  const [initial] = useState(() => (savedRouting ? restoredSteps(savedRouting) : defaults));
  const [hadarSteps, setHadarSteps] = useState(initial.steps);
  // מהרשימה המועדפת / הממונה שהוסרו - נעלמים מהרשימה, ונשלחים בהודעה עם "הוסר = TRUE"
  const [removed, setRemoved] = useState(() => savedRouting?.removed || []);
  const [skippedApprovers] = useState(initial.skipped || []);
  const [isCustomized, setIsCustomized] = useState(!!savedRouting);
  const [selectedUserToAdd, setSelectedUserToAdd] = useState('');
  const [draggedIndex, setDraggedIndex] = useState(null);
  const [config, setConfig] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const validationRules = useValidationRules();

  // הגדרות הסבב (שיקוף קבוצות ה-AME) - דרך שכבת השירותים.
  // התקציב לא נבדק כאן: הוא נבדק ומשוריין ב-EBS (אפיון, סעיף 3.4)
  useEffect(() => {
    let cancelled = false;
    getApprovalConfig().then((cfg) => {
      if (!cancelled) setConfig(cfg);
    }, (err) => {
      if (!cancelled) setLoadError(err?.message || 'לא ניתן לטעון את סבב המאשרים.');
    });
    return () => { cancelled = true; };
  }, []);

  const buyerId = useMemo(() => requisitionBuyerId(lines), [lines]);

  // הסבב המלא: המאשרים מהד"ר, הקבוצות לפי החוקים, והקניין של הדרישה
  const { steps: routingSteps, errors: routingErrors } = useMemo(() => {
    if (!config) return { steps: hadarSteps.map((s, i) => ({ ...s, stage: i + 1 })), errors: [] };
    return buildApprovalList({ lines, headerOrg, buyerId, requesterId: currentUser.id, config, manualSteps: hadarSteps });
  }, [config, hadarSteps, lines, headerOrg, buyerId, currentUser]);
  const groupSteps = routingSteps.filter(s => s.kind === 'GROUP');
  const buyerStep = routingSteps.find(s => s.source === 'BUYER') || null;

  // שמירת הסבב שנערך לסל
  useEffect(() => {
    if (isCustomized) saveCartRouting(currentUser.id, { steps: hadarSteps, removed });
  }, [isCustomized, hadarSteps, removed, currentUser.id]);

  const markCustomized = () => setIsCustomized(true);

  // חזרה לברירת המחדל: הרשימה המועדפת / הממונה הישיר
  const handleResetRouting = () => {
    clearCartRouting(currentUser.id);
    setIsCustomized(false);
    setRemoved([]);
    setHadarSteps(defaultSteps(requesterIds).steps);
  };

  const isLoading = !config;
  const routing = useMemo(() => (config ? routingContext({ steps: routingSteps, lines }) : null), [config, routingSteps, lines]);
  const routingMessages = useMemo(() => (routing ? runScreen('APPROVAL_ROUTING', routing, validationRules) : []), [routing, validationRules]);
  const canSubmit = !isLoading && !isSubmitting && routingSteps.length > 0 && routingErrors.length === 0 && !hasBlocking(routingMessages);

  const inList = (userId) => hadarSteps.some(s => String(s.userId) === String(userId));
  const addableUsers = data.users.filter(u => u.id !== currentUser.id && isUserActive(u) && !inList(u.id));

  const handleAddApprover = () => {
    if (!selectedUserToAdd) return;
    const u = data.users.find(x => String(x.id) === String(selectedUserToAdd));
    if (!u) return;
    // מועדף / ממונה שהוסר ונוסף שוב - חוזר עם המקור שלו ("הוסר = FALSE")
    const wasRemoved = removed.find(r => String(r.userId) === String(u.id));
    const step = wasRemoved ? userStep(u, wasRemoved.source, wasRemoved.title || DEFAULT_TITLE[wasRemoved.source], wasRemoved.forRequester ?? null) : userStep(u, 'ADHOC', DEFAULT_TITLE.ADHOC);
    if (wasRemoved) setRemoved(prev => prev.filter(r => String(r.userId) !== String(u.id)));
    setHadarSteps(prev => [...prev, step]);
    setSelectedUserToAdd('');
    markCustomized();
  };

  const handleRemoveApprover = (stepId) => {
    const step = hadarSteps.find(s => s.id === stepId);
    if (!step) return;
    if (isDefaultSource(step.source)) {
      setRemoved(prev => [...prev.filter(r => String(r.userId) !== String(step.userId)), { userId: step.userId, source: step.source, title: step.title, ...(step.forRequester != null ? { forRequester: step.forRequester } : {}) }]);
    }
    setHadarSteps(prev => prev.filter(s => s.id !== stepId));
    markCustomized();
  };

  // גרירה - רק בין המאשרים מהד"ר (הקבוצות והקניין נעולים)
  const handleDragStart = (e, index) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index);
    setTimeout(() => { if (e.target) e.target.classList.add('opacity-30'); }, 0);
  };
  const handleDragEnter = (e, index) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    setHadarSteps(prev => {
      const next = [...prev];
      next.splice(draggedIndex, 1);
      next.splice(index, 0, prev[draggedIndex]);
      return next;
    });
    setDraggedIndex(index);
    markCustomized();
  };
  const handleDragEnd = (e) => {
    e.target.classList.remove('opacity-30');
    setDraggedIndex(null);
  };

  const handleSubmit = async () => {
    if (!canSubmit || !onSubmitApproval) return;
    setIsSubmitting(true);
    setSubmitError(null);
    // טבלת המאשרים להודעת הדרישה: המאשרים מהד"ר לפי הסדר, ומי שהוסר עם "הוסר = TRUE"
    const result = await onSubmitApproval(routingSteps, approversForStaging(hadarSteps, removed));
    if (result && result.ok === false) {
      setSubmitError(result);
      setIsSubmitting(false);
      return;
    }
    clearCartRouting(currentUser.id);   // הדרישה נשלחה - הסבב השמור לסל כבר לא רלוונטי
    onClose();
  };

  if (!isOpen) return null;

  const drawerAnimation = `
    @keyframes slideInLeft { from { transform: translateX(-100%); } to { transform: translateX(0); } }
    @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
  `;
  const stageOf = (step) => routingSteps.find(s => s.id === step.id)?.stage;

  return (
    <div className="fixed inset-0 z-[150] flex" dir="rtl">
      <style>{drawerAnimation}</style>
      <div onClick={onClose} className="fixed inset-0 bg-gray-900/40 backdrop-blur-xs transition-opacity cursor-pointer" style={{ animation: 'fadeIn 0.3s ease-out' }} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="routing-title"
        data-testid="routing-drawer"
        className="relative flex flex-col w-full max-w-md bg-white dark:bg-gray-800 shadow-2xl h-full border-e border-gray-200 dark:border-gray-700"
        style={{ animation: 'slideInLeft 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
      >
        <div className="p-6 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/20 shrink-0">
          <div className="flex items-center justify-between">
            <h3 id="routing-title" className="text-xl font-black text-gray-900 dark:text-white">סבב מאשרים</h3>
            <button onClick={onClose} aria-label="סגור" className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-all cursor-pointer">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">את המאשרים בחלק העליון אפשר לשנות. קבוצות האישור והקניין נקבעים לפי נוהלי הארגון, ומוצגים כאן לידיעה.</p>
          {isCustomized && (
            <div data-testid="routing-saved" className="mt-3 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800/50 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-indigo-700 dark:text-indigo-300 min-w-0">
                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.2} stroke="currentColor" className="w-4 h-4 shrink-0"><path strokeLinecap="round" strokeLinejoin="round" d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0z" /></svg>
                הסבב שערכת שמור בסל עד השליחה
              </span>
              <button type="button" onClick={handleResetRouting} className="shrink-0 font-bold text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer">חזרה לברירת המחדל</button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-6 scrollbar-thin space-y-5">

          {loadError && <ErrorBox title="לא ניתן לטעון את סבב המאשרים" messages={[loadError]} />}

          <ValidationSummary messages={validationMessages} titles={{ WARNING: 'אזהרות (אפשר לשלוח, והן יירשמו ביומן הפעולות)' }} />
          <ValidationSummary messages={routingMessages} titles={{ ERROR: 'לא ניתן לשלוח לאישור' }} />

          {skippedApprovers.length > 0 && (
            <div data-testid="skipped-approvers" className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-200">
              <div className="font-black mb-1">לא נכנסו לסבב כי עזבו את הארגון</div>
              {skippedApprovers.map((s, i) => <div key={`${s.userId}-${i}`} className="font-medium">{s.name} ({s.why}) {s.leftText}</div>)}
            </div>
          )}
          {routingErrors.length > 0 && <ErrorBox title="לא ניתן להשלים את סבב המאשרים" messages={routingErrors.map(e => e.message)} />}

          {/* --- 1. המאשרים מהד"ר --- */}
          <section aria-labelledby="hadar-approvers-title" data-testid="hadar-approvers">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <h4 id="hadar-approvers-title" className="text-sm font-black text-gray-800 dark:text-gray-100">מאשרים מהד"ר</h4>
              {!onlyMe ? (
                <span data-testid="approvers-source" className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
                  {requesterIds.length > 1 ? 'לפי המזמינים: ' : 'לפי המזמין: '}{requesterIds.map(firstName).filter(Boolean).join(', ')}
                </span>
              ) : defaults.byRequester[0]?.source === 'PREFERRED' ? (
                <span data-testid="approvers-source" className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">מהרשימה המועדפת שלך</span>
              ) : (
                <>
                  <span data-testid="approvers-source" className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300">הממונה הישיר · אין לך רשימה מועדפת</span>
                  {onOpenPreferredApprovers && (
                    <button type="button" onClick={() => { onClose(); onOpenPreferredApprovers(); }} className="text-[11.5px] font-bold text-blue-600 dark:text-blue-400 underline hover:no-underline cursor-pointer">להגדרת רשימה מועדפת</button>
                  )}
                </>
              )}
            </div>

            {hadarSteps.length === 0 ? (
              <p className="text-xs text-gray-500 dark:text-gray-400 py-2" data-testid="hadar-empty">אין מאשרים מהד"ר. אפשר להוסיף מאשר למטה.</p>
            ) : (
              <ol className="space-y-2.5">
                {hadarSteps.map((step, index) => (
                  <li
                    key={step.id}
                    data-testid="routing-step"
                    data-source={step.source}
                    className="flex items-center gap-2.5 group"
                    draggable
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragEnter={(e) => handleDragEnter(e, index)}
                    onDragEnd={handleDragEnd}
                    onDragOver={(e) => e.preventDefault()}
                  >
                    <StageDot n={stageOf(step) ?? index + 1} tone="border-indigo-400 text-indigo-600 dark:text-indigo-300" />
                    <div className={`flex-1 min-w-0 flex items-center gap-3 p-3 rounded-2xl border bg-white dark:bg-gray-800/40 shadow-sm cursor-grab active:cursor-grabbing transition-all ${draggedIndex === index ? 'border-indigo-400 border-dashed bg-indigo-50/50 dark:bg-indigo-900/30' : 'border-gray-200 dark:border-gray-700 hover:shadow-md'}`}>
                      <span className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 font-black flex items-center justify-center shrink-0 pointer-events-none">{step.name?.charAt(0) || '?'}</span>
                      <div className="min-w-0 flex-1 pointer-events-none">
                        <div className="text-[10.5px] font-black text-indigo-600 dark:text-indigo-400" data-testid="step-source-label">
                          {SOURCE_LABEL[step.source] || SOURCE_LABEL.ADHOC}
                          {!onlyMe && step.forRequester != null && <span className="font-bold text-indigo-500/80 dark:text-indigo-300/80"> · של {firstName(step.forRequester)}</span>}
                        </div>
                        <div className="font-black text-gray-900 dark:text-white leading-tight truncate">{step.name}</div>
                        <div className="text-xs text-gray-500 dark:text-gray-400 truncate">{step.role}</div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleRemoveApprover(step.id); }}
                        className="p-2 text-gray-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors cursor-pointer"
                        title="הסר מהסבב"
                        aria-label={`הסר את ${step.name} מהסבב`}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                      </button>
                      <span className="text-gray-300 dark:text-gray-600 opacity-60 group-hover:opacity-100" aria-hidden="true">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 9h16.5m-16.5 6h16.5" /></svg>
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            )}

            <div className="mt-3 p-3.5 border border-dashed border-gray-300 dark:border-gray-600 rounded-2xl bg-gray-50/50 dark:bg-gray-800/30">
              <label htmlFor="add-approver" className="text-xs font-black text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1.5">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-emerald-500" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M19 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zM4 19.235v-.11a6.375 6.375 0 0112.75 0v.109A12.318 12.318 0 0110.374 21c-2.331 0-4.512-.645-6.374-1.766z" /></svg>
                הוספת מאשר לסבב
              </label>
              <div className="flex gap-2">
                <select
                  id="add-approver"
                  value={selectedUserToAdd}
                  onChange={(e) => setSelectedUserToAdd(e.target.value)}
                  className="flex-1 min-w-0 p-2 border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 rounded-xl text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                >
                  <option value="">בחר משתמש...</option>
                  {addableUsers.map(u => (
                    <option key={u.id} value={u.id}>{userDisplayName(u)}{u.job ? ` - ${u.job}` : ''}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddApprover}
                  disabled={!selectedUserToAdd}
                  className="px-4 py-2 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 rounded-xl font-bold text-sm hover:bg-emerald-200 dark:hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  הוסף
                </button>
              </div>
              <p className="text-[11.5px] text-gray-500 dark:text-gray-400 mt-1.5">המאשר יתווסף אחרי המאשרים שלמעלה, לפני קבוצות האישור.</p>
            </div>
          </section>

          {/* --- 2. קבוצות האישור והקניין (לקריאה בלבד) --- */}
          <section aria-labelledby="groups-title" data-testid="approval-groups">
            <div className="flex items-center gap-2 mb-3">
              <span className="flex-1 h-px bg-gray-200 dark:bg-gray-700"></span>
              <h4 id="groups-title" className="text-[13px] font-black text-gray-700 dark:text-gray-200">הסבב דורש אישור של הקבוצות הבאות:</h4>
              <span className="flex-1 h-px bg-gray-200 dark:bg-gray-700"></span>
            </div>
            {isLoading && !loadError ? (
              <p className="text-xs text-gray-400 py-2">טוען את קבוצות האישור...</p>
            ) : (
              <ol className="space-y-2.5">
                {groupSteps.map(step => (
                  <li key={step.id} className="flex items-start gap-2.5" data-testid="group-step" data-group={step.groupCode}>
                    <span className="mt-3"><StageDot n={step.stage} tone="border-teal-400 text-teal-600 dark:text-teal-300" /></span>
                    <div className="flex-1 min-w-0 flex items-start gap-3 p-3 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/30">
                      <span className="w-10 h-10 rounded-full bg-teal-50 dark:bg-teal-900/30 text-teal-600 dark:text-teal-300 flex items-center justify-center shrink-0"><LockIcon /></span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-black text-teal-700 dark:text-teal-300">{step.name}</div>
                        {step.reasons?.length > 0 && (
                          <div className="text-[11.5px] font-semibold text-teal-700/90 dark:text-teal-300/90">
                            {step.reasons.map(r => <div key={r.ruleId}>{reasonText(r)}</div>)}
                          </div>
                        )}
                        <GroupMembers memberIds={step.members} serial={step.votingMethod === 'SERIAL'} />
                        {step.departedMembers?.length > 0 && (
                          <div data-testid="departed-members" className="text-[11px] font-semibold text-gray-400 dark:text-gray-500 mt-1">
                            לא נמשכו (עזבו את הארגון): {step.departedMembers.join(', ')}
                          </div>
                        )}
                        <div className="text-[11.5px] text-gray-500 dark:text-gray-400 mt-1.5" data-testid="group-voting">
                          {step.votingMethod === 'SERIAL' ? 'כל חברי הקבוצה מאשרים, אחד אחרי השני לפי הסדר' : 'אחד מחברי הקבוצה מאשר בשם כולם'}
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
                {buyerStep && (
                  <li className="flex items-center gap-2.5" data-testid="buyer-step">
                    <StageDot n={buyerStep.stage} tone="border-purple-400 text-purple-600 dark:text-purple-300" />
                    <div className="flex-1 min-w-0 flex items-center gap-3 p-3 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/30">
                      <span className="w-10 h-10 rounded-full bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 font-black flex items-center justify-center shrink-0">{buyerStep.name?.charAt(0) || '?'}</span>
                      <div className="min-w-0">
                        <div className="text-[10.5px] font-black text-purple-600 dark:text-purple-400">קניין</div>
                        <div className="font-black text-gray-900 dark:text-white leading-tight">{buyerStep.name}</div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">{buyerStep.role}</div>
                      </div>
                    </div>
                  </li>
                )}
                {groupSteps.length === 0 && !buyerStep && (
                  <li className="text-xs text-gray-500 dark:text-gray-400 py-1">אין קבוצות אישור לדרישה הזו.</li>
                )}
              </ol>
            )}
            <p className="mt-3 text-[11.5px] text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-900/30 rounded-xl px-3 py-2">הרשימה הסופית תוצג בפרטי הדרישה אחרי שהדרישה תיקלט.</p>
          </section>
        </div>

        <div className="p-6 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/20 shrink-0 space-y-3">
          {submitError && <ErrorBox title={submitError.message} messages={submitError.errors || []} />}
          <button
            className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-black text-sm shadow-lg shadow-blue-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" /></svg>
            {isSubmitting ? 'שולח...' : 'שלח דרישה לאישור'}
          </button>
        </div>
      </div>
    </div>
  );
}
