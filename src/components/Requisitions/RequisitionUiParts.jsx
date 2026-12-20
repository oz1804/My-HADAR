import { STATUS_META, ICON_PATHS, lookup } from './requisitionUi';

// דרישה שהמשתמש הוא המזמין שלה ומישהו אחר יצר: צפייה והעתקה לסל בלבד
export function RequesterTag({ creatorId }) {
  const creator = lookup.user(creatorId);
  return (
    <span data-testid="requester-tag" title={creator ? `נוצרה על ידי ${creator}. אפשר לצפות ולהעתיק לסל` : undefined}
      className="shrink-0 inline-flex items-center gap-1 text-[10.5px] font-bold px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300 whitespace-nowrap">
      {creator ? `נוצרה ע"י ${creator}` : 'את/ה המזמין'}
    </span>
  );
}

// תגית סטטוס צבעונית
export function StatusBadge({ status, size = 'sm' }) {
  const meta = STATUS_META[status] || STATUS_META.INCOMPLETE;
  const sizeClass = size === 'lg' ? 'text-sm px-3 py-1.5' : 'text-xs px-2.5 py-1';
  return (
    <span className={`inline-flex items-center gap-1.5 font-bold rounded-lg whitespace-nowrap ${sizeClass} ${meta.badge}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dot}`}></span>
      {meta.label}
    </span>
  );
}

// אייקון לפי שם
export function Icon({ name, className = 'w-5 h-5', strokeWidth = 2 }) {
  const paths = [].concat(ICON_PATHS[name] || []);
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={strokeWidth} stroke="currentColor" className={className} aria-hidden="true">
      {paths.map((d, i) => <path key={i} strokeLinecap="round" strokeLinejoin="round" d={d} />)}
    </svg>
  );
}

