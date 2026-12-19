import { HomeIcon } from './HomeParts';
import HomeRequisitionsCard from './HomeRequisitionsCard';
import HomeApprovalsCard from './HomeApprovalsCard';
import HomeCartCard from './HomeCartCard';
import HomeReorderCard from './HomeReorderCard';
import { attentionSummary, attentionText, greetingFor } from '../../utils/homeDashboard';

// ==========================================
// עמוד הבית
// - פס "דורשות טיפול" (רק כשיש דרישה בשגיאה / שהסבב שלה לא הופעל)
// - "הדרישות שלי" (שני שלישים) וטור צד (שליש):
//     "ממתינים לאישורך" - רק כשיש; "הסל שלך" - רק כשיש בו שורות.
//     אין ממתינים: הסל מקבל את כל הטור (תצוגה מורחבת). אין אף אחד מהם: "הדרישות שלי" לכל הרוחב.
// - "הזמן שוב": הפריטים האחרונים / המועדפים
// בטלפון: קודם מה שדורש פעולה (הפס, האישורים, הסל), ואחריהם הדרישות
// ==========================================
export default function HomeDashboard({
  currentUser,
  myRequisitions = [],
  pendingApprovals = [],
  cartLines = [],
  lockedLines = [],
  editingRequisition = null,
  favoriteItems = [],
  globalOrg = '',
  onNavigate,
  onAddToCart
}) {
  const attention = attentionSummary(myRequisitions);
  const showApprovals = pendingApprovals.length > 0;
  const showCart = cartLines.length > 0 || lockedLines.length > 0 || !!editingRequisition;
  const hasSide = showApprovals || showCart;
  const today = new Date();

  const openList = (statusFilter) => onNavigate('requisitions', statusFilter ? { statusFilter } : null);

  return (
    <div className="space-y-5" data-testid="home-dashboard">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl md:text-3xl font-black text-gray-900 dark:text-white">
          {greetingFor(today)}{currentUser?.firstName ? `, ${currentUser.firstName}` : ''}
        </h1>
        <span className="text-sm text-gray-500 dark:text-gray-400 hidden sm:inline">
          {today.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        </span>
      </div>

      {attention.total > 0 && (
        <div role="status" className="flex items-center gap-3 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-900/20 px-4 py-3 text-rose-800 dark:text-rose-200" data-testid="home-attention">
          <HomeIcon name="warning" className="w-5 h-5 shrink-0" />
          <span className="font-bold text-sm md:text-base flex-1">{attentionText(attention)}</span>
          <button type="button" onClick={() => openList('ATTENTION')} className="text-sm font-bold underline hover:no-underline cursor-pointer shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-rose-400 rounded">
            הצג
          </button>
        </div>
      )}

      <div className={`grid gap-5 ${hasSide ? 'xl:grid-cols-3' : ''}`}>
        <HomeRequisitionsCard
          className={hasSide ? 'xl:col-span-2' : ''}
          requisitions={myRequisitions}
          onOpenList={openList}
          onOpenRequisition={(id) => onNavigate('requisitions', id)}
        />
        {hasSide && (
          // בטלפון ובמסך צר הטור הזה מוצג לפני הדרישות; מ-xl - משמאל להן ובאותו גובה
          <div className={`order-first xl:order-none flex flex-col gap-5 ${showApprovals && showCart ? 'md:grid md:grid-cols-2 xl:flex' : ''}`} data-testid="home-side">
            {showApprovals && <HomeApprovalsCard pendingApprovals={pendingApprovals} onOpen={() => onNavigate('approvals')} />}
            {showCart && (
              <HomeCartCard
                cartLines={cartLines}
                lockedLines={lockedLines}
                editingRequisition={editingRequisition}
                globalOrg={globalOrg}
                expanded={!showApprovals}
                onOpenCheckout={() => onNavigate('checkout')}
              />
            )}
          </div>
        )}
      </div>

      <HomeReorderCard
        requisitions={myRequisitions}
        favoriteItems={favoriteItems}
        globalOrg={globalOrg}
        onAddToCart={onAddToCart}
        onOpenItem={(id) => onNavigate('item-details', id)}
        onOpenFavorites={() => onNavigate('favorite-items')}
        onOpenGuide={() => onNavigate('user-guide')}
      />
    </div>
  );
}
