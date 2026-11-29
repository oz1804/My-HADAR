import data from '../../data/data.json';
import LovCombobox from '../Checkout/LovCombobox';
import { userName } from '../../utils/requisitionSearch';

// ==========================================
// פאנל הסינון במסך "הדרישות שלי"
// מזמין, ספק וארגון מלאי - שדות LOV מתוך data.json (ערך מהרשימה, או טקסט חופשי שמחפש לפי שם)
// ==========================================
const labelCls = 'block text-xs font-bold text-gray-600 dark:text-gray-300 mb-1.5';
const inputCls = 'w-full p-2.5 text-sm rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white outline-none focus:border-blue-500 transition-colors';

const users = data.users || [];
const suppliers = data.suppliers || [];
const orgs = data.inventoryOrganizations || [];

export default function RequisitionFilters({ filters, onChange, onClear, resultCount }) {
  const set = (patch) => onChange({ ...filters, ...patch });
  const lov = (idKey, textKey) => ({
    value: filters[idKey],
    text: filters[textKey],
    onCommit: ({ value, text }) => set({ [idKey]: value ?? '', [textKey]: text ?? '' }),
    size: 'md'
  });

  return (
    <div id="requisition-filters" className="mb-5 p-4 md:p-5 rounded-2xl bg-gray-50 dark:bg-gray-900/40 border border-gray-100 dark:border-gray-700">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <fieldset className="min-w-0">
          <legend className={labelCls}>תאריך יצירה (מ – עד)</legend>
          <div className="grid grid-cols-2 gap-2">
            <input type="date" aria-label="תאריך יצירה מ" value={filters.dateFrom} max={filters.dateTo || undefined} onChange={(e) => set({ dateFrom: e.target.value })} className={inputCls} />
            <input type="date" aria-label="תאריך יצירה עד" value={filters.dateTo} min={filters.dateFrom || undefined} onChange={(e) => set({ dateTo: e.target.value })} className={inputCls} />
          </div>
        </fieldset>

        <fieldset className="min-w-0">
          <legend className={labelCls}>סכום כולל ₪ (מ – עד)</legend>
          <div className="grid grid-cols-2 gap-2">
            <input type="number" min="0" inputMode="decimal" placeholder="מ-" aria-label="סכום כולל מ" value={filters.totalMin} onChange={(e) => set({ totalMin: e.target.value })} className={inputCls} />
            <input type="number" min="0" inputMode="decimal" placeholder="עד" aria-label="סכום כולל עד" value={filters.totalMax} onChange={(e) => set({ totalMax: e.target.value })} className={inputCls} />
          </div>
        </fieldset>

        <div className="min-w-0">
          <label className={labelCls}>מזמין</label>
          <LovCombobox
            ariaLabel="מזמין"
            items={users} validItems={users}
            getCode={userName} getName={u => u.job || ''} getDisplay={userName}
            placeholder="הקלד שם מזמין..."
            {...lov('requesterId', 'requesterText')}
          />
        </div>

        <div className="min-w-0">
          <label className={labelCls}>ארגון מלאי</label>
          <LovCombobox
            ariaLabel="ארגון מלאי"
            items={orgs} validItems={orgs}
            getCode={o => o.code} getName={o => o.name} getDisplay={o => `${o.code} - ${o.name}`}
            placeholder="הקלד ארגון..."
            {...lov('orgId', 'orgText')}
          />
        </div>

        <div className="min-w-0">
          <label className={labelCls}>ספק</label>
          <LovCombobox
            ariaLabel="ספק"
            items={suppliers} validItems={suppliers}
            getCode={s => s.name} getName={s => s.supplierCode} getDisplay={s => s.name}
            placeholder="הקלד שם ספק..."
            {...lov('supplierId', 'supplierText')}
          />
        </div>

        <div className="min-w-0">
          <label htmlFor="rf-po" className={labelCls}>הזמנה</label>
          <input id="rf-po" type="text" dir="ltr" placeholder="מספר הזמנה" value={filters.po} onChange={(e) => set({ po: e.target.value })} className={`${inputCls} text-end placeholder:text-end`} />
        </div>

        <div className="min-w-0">
          <label htmlFor="rf-item" className={labelCls}>פריט</label>
          <input id="rf-item" type="text" placeholder="תיאור הפריט" value={filters.item} onChange={(e) => set({ item: e.target.value })} className={inputCls} />
        </div>

        <div className="min-w-0">
          <label htmlFor="rf-sku" className={labelCls}>מק"ט</label>
          <input id="rf-sku" type="text" dir="ltr" placeholder='מק"ט' value={filters.sku} onChange={(e) => set({ sku: e.target.value })} className={`${inputCls} text-end placeholder:text-end`} />
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 mt-4 pt-4 border-t border-gray-200/70 dark:border-gray-700">
        <span className="text-sm font-semibold text-gray-500 dark:text-gray-400">{resultCount} דרישות תואמות</span>
        <button type="button" onClick={onClear} className="text-sm font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">נקה סינון</button>
      </div>
    </div>
  );
}
