import { useEffect, useMemo, useState } from 'react';
import { canDoAction, canCancelRequisition, canCancelRequisitionLine, activeLines, isAmendment } from '../hooks/useAppData';
import { STATUS_META, STATUS_ORDER, TRANSIENT_STATUSES, ACTION_META, formatMoney, formatDate } from './Requisitions/requisitionUi';
import RequisitionNumber from './Requisitions/RequisitionNumber';
import { requisitionRef } from '../utils/requisitionNumbers';
import { StatusBadge, Icon, RequesterTag } from './Requisitions/RequisitionUiParts';
import RequisitionDetails from './Requisitions/RequisitionDetails';
import RequisitionActionModals from './Requisitions/RequisitionActionModals';
import { getDocsForRequisition } from '../utils/purchaseOrders';
import { PoDocChip } from './PurchaseOrders/PoLinks';
import Pagination from './common/Pagination';
import RequisitionFilters from './Requisitions/RequisitionFilters';
import { EMPTY_FILTERS, indexRequisition, matchesSearch, matchesFilters, activeFilterChips } from '../utils/requisitionSearch';
import { STATUS_GROUPS, statusesForFilter } from '../utils/homeDashboard';

// מעל 25 דרישות - חלוקה לעמודים
const PAGE_SIZE = 25;

// סדר כפתורי הפעולה בשורה של הטבלה
const ROW_ACTIONS = ['edit', 'copy', 'cancel', 'delete'];

// כפתור אייקון קטן לפעולה בשורה
function RowActionButton({ action, onClick, showLabel = false, req = null }) {
  const meta = action === 'edit' && isAmendment(req) ? ACTION_META.amend : ACTION_META[action];
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      title={meta.label}
      aria-label={meta.label}
      className={`flex items-center gap-1.5 p-2 rounded-lg text-gray-400 dark:text-gray-500 transition-colors cursor-pointer ${showLabel ? 'text-xs font-bold text-gray-500 dark:text-gray-400' : ''} ${meta.hover}`}
    >
      <Icon name={meta.icon} className="w-[18px] h-[18px]" />
      {showLabel && meta.label}
    </button>
  );
}

// ההזמנה הראשונה שקושרה לדרישה (+ מונה אם יש עוד)
function FirstPoDoc({ req, onOpen }) {
  const docs = getDocsForRequisition(req);
  if (docs.length === 0) return <span className="text-gray-300 dark:text-gray-600">—</span>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <PoDocChip doc={docs[0]} onOpen={onOpen} />
      {docs.length > 1 && (
        <span
          dir="ltr"
          className="text-[11px] font-bold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded-md whitespace-nowrap"
          title={`הזמנות נוספות: ${docs.slice(1).map(d => d.number).join(', ')}`}
        >
          +{docs.length - 1}
        </span>
      )}
    </span>
  );
}

// תגית קטנה לדרישה שפתוחה כרגע בסל
function InCartTag() {
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700 bg-blue-50 dark:bg-blue-900/40 dark:text-blue-300 px-2 py-0.5 rounded-md whitespace-nowrap">
      <Icon name="cart" className="w-3 h-3" strokeWidth={2.5} />
      בעריכה בסל
    </span>
  );
}

export default function MyRequisitions({
  requisitions = [],          // הדרישות של המשתמש המחובר (myRequisitions מה-Hook)
  cartLines = [],
  editingRequisitionId = null,
  onStartEdit,
  onCopy,
  onDelete,
  onCancel,
  onCancelLine,
  onNavigate,
  onBackToHome,
  selectedId = null,          // הדרישה הפתוחה מגיעה מהניווט של האפליקציה (viewPayload).
  initialStatusFilter = 'ALL', // סינון התחלתי (מעמוד הבית): סטטוס, או קבוצה מ-STATUS_GROUPS
  onSelect,                   // לחיצה על "הדרישות שלי" ב-Navbar מנווטת בלי מזהה -> חזרה לרשימה
  onOpenDoc                   // פתיחת מסך הזמנה: (doc, fromRequisitionId|null, focusPoLineId?)
}) {
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const activeGroup = STATUS_GROUPS[statusFilter] || null;
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [pageState, setPageState] = useState({ key: '', page: 1 });
  const setSelectedId = (id) => onSelect(id);

  // מעבר בין הרשימה למסך פרטים - גלילה לראש העמוד
  useEffect(() => { window.scrollTo({ top: 0 }); }, [selectedId]);
  const [modal, setModal] = useState(null); // { type, requisition, isEditing }

  const cartCount = cartLines.length;
  const editingReq = requisitions.find(r => r.id === editingRequisitionId) || null;
  const selectedReq = selectedId ? requisitions.find(r => r.id === selectedId) || null : null;

  // אינדקס חיפוש לכל דרישה (מספרי הזמנות, שמות מזמינים וספקים, מק"טים)
  const indexed = useMemo(() => requisitions.map(indexRequisition), [requisitions]);

  // חיפוש חופשי + סינון לפי שדות (לפני סינון הסטטוס, כדי שהמונים בשבבים יתאימו לחיפוש)
  const matched = useMemo(
    () => indexed.filter(ix => matchesSearch(ix, search) && matchesFilters(ix, filters)).map(ix => ix.req),
    [indexed, search, filters]
  );

  // ספירה לכל סטטוס (לשבבי הסינון)
  const counts = useMemo(() => {
    const c = { ALL: matched.length };
    STATUS_ORDER.forEach(s => { c[s] = 0; });
    matched.forEach(r => { c[r.status] = (c[r.status] || 0) + 1; });
    return c;
  }, [matched]);

  const filtered = useMemo(
    () => {
      const statuses = statusesForFilter(statusFilter);
      return statuses ? matched.filter(r => statuses.includes(r.status)) : matched;
    },
    [matched, statusFilter]
  );

  const chips = activeFilterChips(filters);
  const isFiltering = statusFilter !== 'ALL' || search.trim() !== '' || chips.length > 0;
  const clearAll = () => { setStatusFilter('ALL'); setSearch(''); setFilters(EMPTY_FILTERS); };

  // עמודים: העמוד נשמר יחד עם החיפוש והסינון שהוא שייך להם - שינוי בהם מחזיר לעמוד הראשון
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const filterKey = JSON.stringify([search, filters, statusFilter]);
  const page = pageState.key === filterKey ? Math.min(pageState.page, totalPages) : 1;
  const setPage = (p) => setPageState({ key: filterKey, page: p });
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const goToPage = (p) => {
    setPage(p);
    document.getElementById('my-requisitions-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // ==========================================
  // ניתוב פעולות - כולל טיפול בהתנגשות עם הסל
  // ==========================================
  // האם הפעולה מוצגת בשורה של הרשימה (ביטול - רק לדרישה שאין לה הזמנות)
  const isRowActionAllowed = (req, a) => (a === 'cancel' ? canCancelRequisition(req) : canDoAction(req, a));

  const handleAction = (action, req, line = null) => {
    if (action === 'view') { setSelectedId(req.id); return; }

    if (action === 'edit') {
      // הדרישה כבר פתוחה בסל - פשוט ממשיכים לעריכה בלי לדרוס שינויים
      if (req.id === editingRequisitionId && cartCount > 0) { onNavigate('checkout'); return; }
      if (cartCount > 0) { setModal({ type: 'edit', requisition: req }); return; }
      if (req.status === 'IN PROCESS' || req.status === 'RECEIVED') { setModal({ type: 'withdraw', requisition: req }); return; }
      onStartEdit(req.id);
      return;
    }

    if (action === 'copy') {
      if (cartCount > 0) { setModal({ type: 'copy', requisition: req }); return; }
      onCopy(req.id, 'overwrite');
      return;
    }

    if (action === 'delete') { setModal({ type: 'delete', requisition: req, isEditing: req.id === editingRequisitionId && cartCount > 0 }); return; }
    if (action === 'cancel') { if (canCancelRequisition(req)) setModal({ type: 'cancel', requisition: req }); return; }
    if (action === 'cancelLine' && canCancelRequisitionLine(req, line)) {
      setModal({ type: 'cancelLine', requisition: req, line, isLastActiveLine: activeLines(req).length === 1 });
    }
  };

  const closeModal = () => setModal(null);

  const modalElement = (
    <RequisitionActionModals
      modal={modal}
      onClose={closeModal}
      cartCount={cartCount}
      editingNumber={editingReq && modal && editingReq.id !== modal.requisition.id ? requisitionRef(editingReq) : null}
      onConfirmEdit={(saveCartFirst) => { const id = modal.requisition.id; closeModal(); onStartEdit(id, { saveCartFirst }); }}
      onConfirmCopy={(mode) => { const id = modal.requisition.id; closeModal(); onCopy(id, mode); }}
      onConfirmDelete={() => {
        const id = modal.requisition.id;
        closeModal();
        if (onDelete(id) && id === selectedId) setSelectedId(null);
      }}
      onConfirmCancel={() => { const id = modal.requisition.id; closeModal(); onCancel(id); }}
      onConfirmCancelLine={() => { const { requisition, line } = modal; closeModal(); onCancelLine(requisition.id, line.id); }}
    />
  );

  // ==========================================
  // מסך פרטי דרישה
  // ==========================================
  if (selectedReq) {
    return (
      <>
        <RequisitionDetails
          requisition={selectedReq}
          isEditing={selectedReq.id === editingRequisitionId && cartCount > 0}
          onAction={handleAction}
          onBack={() => setSelectedId(null)}
          onContinueEditing={() => onNavigate('checkout')}
          onOpenDoc={(doc, focusPoLineId) => onOpenDoc(doc, selectedReq.id, focusPoLineId)}
        />
        {modalElement}
      </>
    );
  }

  // ==========================================
  // מסך רשימת הדרישות
  // ==========================================
  return (
    <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-sm p-5 md:p-8 mt-6 transition-colors duration-300 border border-gray-100 dark:border-gray-700" dir="rtl">

      {/* --- אזור כותרת --- */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b pb-5 border-gray-100 dark:border-gray-700 mb-6 gap-4">
        <div>
          <h2 className="text-2xl font-black text-gray-900 dark:text-white flex items-center gap-3">
            <div className="p-2 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl">
              <Icon name="list" className="w-6 h-6" />
            </div>
            הדרישות שלי
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-2 font-medium">
            מעקב אחר כל הדרישות שיצרת: צפייה, עריכה, העתקה לסל וביטול.
          </p>
        </div>
        <button
          onClick={onBackToHome}
          className="flex items-center gap-2 px-5 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200 rounded-xl font-bold transition-colors cursor-pointer shrink-0 shadow-sm"
        >
          <Icon name="back" className="w-4 h-4" strokeWidth={2.5} />
          חזור ללוח הבקרה
        </button>
      </div>

      {requisitions.length === 0 ? (
        /* --- מצב ריק --- */
        <div className="text-center py-16 px-4 bg-gray-50/50 dark:bg-gray-900/30 rounded-3xl border border-dashed border-gray-200 dark:border-gray-700 animate-fade-in">
          <Icon name="list" className="w-16 h-16 mx-auto text-gray-300 dark:text-gray-600 mb-4" strokeWidth={1.5} />
          <p className="text-gray-800 dark:text-gray-200 font-black text-xl">עדיין אין לך דרישות.</p>
          <p className="text-gray-500 dark:text-gray-400 mt-2 max-w-sm mx-auto">
            דרישה נוצרת כשאתה שומר את הסל או שולח אותו לסבב אישורים ממסך הסל המורחב.
          </p>
          {cartCount > 0 && (
            <button onClick={() => onNavigate('checkout')} className="mt-6 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-colors shadow-md cursor-pointer">
              מעבר לסל ({cartCount})
            </button>
          )}
        </div>
      ) : (
        <>
          {/* --- חיפוש חופשי וכפתור הסינון --- */}
          <div id="my-requisitions-list" className="flex gap-2 mb-4 scroll-mt-28">
            <div className="relative flex-1 min-w-0">
              <Icon name="search" className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-gray-400 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="חיפוש דרישות"
                placeholder='חיפוש חופשי: מספר דרישה, הזמנה, מזמין, תיאור, ספק או מק"ט'
                className="w-full ps-9 pe-3 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-gray-800 transition-all outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFilters(v => !v)}
              aria-expanded={showFilters}
              aria-controls="requisition-filters"
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold border transition-colors cursor-pointer shrink-0 ${showFilters || chips.length > 0 ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-900/30 dark:text-blue-300' : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50'}`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 0 1-.659 1.591l-5.432 5.432a2.25 2.25 0 0 0-.659 1.591v2.927a2.25 2.25 0 0 1-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 0 0-.659-1.591L3.659 7.409A2.25 2.25 0 0 1 3 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0 1 12 3Z" /></svg>
              סינון
              {chips.length > 0 && <span className="min-w-5 h-5 px-1 rounded-full bg-blue-600 text-white text-[11px] flex items-center justify-center">{chips.length}</span>}
            </button>
          </div>

          {showFilters && (
            <RequisitionFilters filters={filters} onChange={setFilters} onClear={() => setFilters(EMPTY_FILTERS)} resultCount={matched.length} />
          )}

          {/* --- שבבי סטטוס --- */}
          <div className="flex gap-2 overflow-x-auto pb-1 -mb-1 custom-scrollbar lg:flex-wrap lg:overflow-visible mb-4">
            {/* סינון לפי קבוצת סטטוסים (נפתח מעמוד הבית, למשל "דורשות טיפול") - לחיצה מבטלת */}
            {activeGroup && (
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                data-testid="status-group-chip"
                aria-label={`ביטול הסינון: ${activeGroup.label}`}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-bold whitespace-nowrap bg-gray-900 text-white dark:bg-white dark:text-gray-900 shadow-sm cursor-pointer"
              >
                {activeGroup.label}
                <span className="text-xs opacity-80">{filtered.length}</span>
                <Icon name="x" className="w-3.5 h-3.5" strokeWidth={2.5} />
              </button>
            )}
            {['ALL', ...STATUS_ORDER].map(s => {
              const isActive = statusFilter === s;
              const count = counts[s] || 0;
              if (TRANSIENT_STATUSES.includes(s) && count === 0 && !isActive) return null;
              const label = s === 'ALL' ? 'הכל' : STATUS_META[s].label;
              const activeClass = s === 'ALL' ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900' : STATUS_META[s].chipActive;
              return (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  disabled={count === 0 && s !== 'ALL' && !isActive}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${isActive ? `${activeClass} shadow-sm` : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-700/60 dark:text-gray-300 dark:hover:bg-gray-700'}`}
                >
                  {s !== 'ALL' && !isActive && <span className={`w-1.5 h-1.5 rounded-full ${STATUS_META[s].dot}`}></span>}
                  {label}
                  <span className={`text-xs ${isActive ? 'opacity-80' : 'text-gray-400 dark:text-gray-500'}`}>{count}</span>
                </button>
              );
            })}
          </div>

          {/* --- סינונים פעילים --- */}
          {chips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mb-4" aria-label="סינונים פעילים">
              {chips.map(c => (
                <span key={c.keys[0]} className="inline-flex items-center gap-1.5 ps-3 pe-1.5 py-1 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200 text-xs font-bold border border-blue-100 dark:border-blue-800/60">
                  {c.label}
                  <button
                    type="button"
                    onClick={() => setFilters(f => ({ ...f, ...Object.fromEntries(c.keys.map(k => [k, EMPTY_FILTERS[k]])) }))}
                    aria-label={`הסר סינון: ${c.label}`}
                    className="p-0.5 rounded-full hover:bg-blue-100 dark:hover:bg-blue-800/60 cursor-pointer"
                  >
                    <Icon name="x" className="w-3.5 h-3.5" strokeWidth={2.5} />
                  </button>
                </span>
              ))}
              <button type="button" onClick={() => setFilters(EMPTY_FILTERS)} className="text-xs font-bold text-gray-500 dark:text-gray-400 hover:text-blue-600 hover:underline cursor-pointer">נקה הכל</button>
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="text-center py-12 text-gray-500 dark:text-gray-400 bg-gray-50/50 dark:bg-gray-900/30 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700">
              <p className="font-bold">לא נמצאו דרישות התואמות לחיפוש ולסינון.</p>
              {isFiltering && <button onClick={clearAll} className="mt-2 text-sm font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">נקה חיפוש וסינון</button>}
            </div>
          ) : (
            <>
              {/* --- טבלה (מסכים רחבים) --- */}
              <div className="hidden md:block relative overflow-x-auto rounded-2xl border border-gray-100 dark:border-gray-700">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 dark:bg-gray-900/50 text-xs font-bold text-gray-500 dark:text-gray-400">
                    <tr>
                      <th className="text-start px-4 py-3">מספר</th>
                      <th className="text-start px-4 py-3">תיאור</th>
                      <th className="text-start px-4 py-3">נוצרה</th>
                      <th className="text-start px-4 py-3">שורות</th>
                      <th className="text-end px-4 py-3">סה"כ</th>
                      <th className="text-start px-4 py-3">הזמנה</th>
                      <th className="text-start px-4 py-3">סטטוס</th>
                      <th className="text-end px-4 py-3"><span className="sr-only">פעולות</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                    {paged.map(req => {
                      const isEditing = req.id === editingRequisitionId && cartCount > 0;
                      return (
                        <tr
                          key={req.id}
                          onClick={() => handleAction('view', req)}
                          className={`group cursor-pointer transition-colors hover:bg-blue-50/40 dark:hover:bg-gray-700/40 ${req.status === 'CANCELLED' ? 'opacity-70' : ''}`}
                        >
                          <td className="px-4 py-3"><RequisitionNumber req={req} /></td>
                          <td className="px-4 py-3.5 max-w-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={`truncate ${req.description ? 'font-semibold text-gray-800 dark:text-gray-200' : 'text-gray-400 italic'}`}>
                                {req.description || 'ללא תיאור'}
                              </span>
                              {isEditing && <InCartTag />}
                              {req.viewerRole === 'REQUESTER' && <RequesterTag creatorId={req.creatorId} />}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-gray-600 dark:text-gray-400 whitespace-nowrap">{formatDate(req.creationDate)}</td>
                          <td className="px-4 py-3.5 text-gray-600 dark:text-gray-400">{(req.lines || []).length}</td>
                          <td className="px-4 py-3.5 text-end font-bold text-gray-900 dark:text-white whitespace-nowrap">{formatMoney(req.total)}</td>
                          <td className="px-4 py-3.5"><FirstPoDoc req={req} onOpen={(doc) => onOpenDoc(doc, null)} /></td>
                          <td className="px-4 py-3.5"><StatusBadge status={req.status} /></td>
                          <td className="px-3 py-2">
                            <div className="flex items-center justify-end gap-0.5">
                              {ROW_ACTIONS.filter(a => isRowActionAllowed(req, a)).map(a => (
                                <RowActionButton key={a} action={a} req={req} onClick={() => handleAction(a, req)} />
                              ))}
                              <Icon name="chevronLeft" className="w-4 h-4 text-gray-300 dark:text-gray-600 ms-1 group-hover:text-blue-500 transition-colors" strokeWidth={2.5} />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* --- כרטיסיות (מובייל) --- */}
              <div className="md:hidden space-y-3">
                {paged.map(req => {
                  const isEditing = req.id === editingRequisitionId && cartCount > 0;
                  return (
                    <div
                      key={req.id}
                      onClick={() => handleAction('view', req)}
                      className={`p-4 rounded-2xl border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800/40 active:bg-gray-50 dark:active:bg-gray-700/40 cursor-pointer ${req.status === 'CANCELLED' ? 'opacity-70' : ''}`}
                    >
                      <div className="flex justify-between items-start gap-3">
                        <div className="min-w-0">
                          <RequisitionNumber req={req} strong />
                          <div className={`text-sm mt-0.5 truncate ${req.description ? 'text-gray-700 dark:text-gray-300 font-semibold' : 'text-gray-400 italic'}`}>
                            {req.description || 'ללא תיאור'}
                          </div>
                          {req.viewerRole === 'REQUESTER' && <div className="mt-1"><RequesterTag creatorId={req.creatorId} /></div>}
                        </div>
                        <StatusBadge status={req.status} />
                      </div>
                      <div className="flex justify-between items-end mt-3">
                        <div className="text-xs text-gray-500 dark:text-gray-400 space-y-1">
                          <div>{formatDate(req.creationDate)} · {(req.lines || []).length} שורות</div>
                          {getDocsForRequisition(req).length > 0 && <FirstPoDoc req={req} onOpen={(doc) => onOpenDoc(doc, null)} />}
                          {isEditing && <InCartTag />}
                        </div>
                        <div className="font-black text-gray-900 dark:text-white">{formatMoney(req.total)}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 mt-3 pt-3 border-t border-gray-100 dark:border-gray-700 -mx-1">
                        {ROW_ACTIONS.filter(a => isRowActionAllowed(req, a)).map(a => (
                          <RowActionButton key={a} action={a} req={req} showLabel onClick={() => handleAction(a, req)} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} onChange={goToPage} unit="דרישות" />
            </>
          )}
        </>
      )}

      {modalElement}
    </div>
  );
}
