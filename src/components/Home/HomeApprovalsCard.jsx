import { HomeCard, HomeCardHeader } from './HomeParts';
import { daysSince } from '../../utils/homeDashboard';

// ==========================================
// "ממתינים לאישורך": מוצג רק כשיש דרישות שממתינות למשתמש
// pendingApprovals ממוינות מהוותיקה לחדשה (מה-Hook)
// ==========================================
export default function HomeApprovalsCard({ pendingApprovals = [], onOpen }) {
  const count = pendingApprovals.length;
  const oldest = pendingApprovals[0];
  const days = oldest ? daysSince(oldest.lastUpdateDate || oldest.creationDate) : 0;
  const waitText = count === 0 ? '' : days === 0 ? 'הוותיקה נכנסה היום' : days === 1 ? 'הוותיקה ממתינה יום אחד' : `הוותיקה ממתינה ${days} ימים`;

  return (
    <HomeCard aria-labelledby="home-approvals-title" data-testid="home-approvals">
      <HomeCardHeader icon="approvals" title="ממתינים לאישורך" id="home-approvals-title" />
      <div className="flex items-baseline gap-3">
        <span className="text-5xl font-black text-blue-700 dark:text-blue-300 leading-none" data-testid="home-approvals-count">{count}</span>
        <span className="text-sm text-gray-500 dark:text-gray-400">{count === 1 ? 'דרישה' : 'דרישות'} · {waitText}</span>
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="mt-4 w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-800"
      >
        לאישורים
      </button>
    </HomeCard>
  );
}
