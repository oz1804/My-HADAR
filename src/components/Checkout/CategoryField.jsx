import LovCombobox from './LovCombobox';
import { CATEGORIES, activeCategories, categoryById } from '../../utils/categories';

// ==========================================
// שדה קטגוריה (LOV של קטגוריות הרכש הפעילות, הכללית ראשונה)
// locked: שורה של פריט מהקטלוג - הקטגוריה של הפריט, לקריאה בלבד
// ==========================================
const code = (c) => c.code;
const name = (c) => c.description;
const display = (c) => `${c.code} - ${c.description}`;

export default function CategoryField({ value, onChange, locked = false, size = 'form', toneClass = '', ariaLabel = 'קטגוריה', lockedNote = 'לפי הפריט' }) {
  if (locked) {
    const c = categoryById(value);
    return (
      <div
        data-testid="category-locked" aria-label={ariaLabel} title={lockedNote}
        className="w-full p-2.5 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800/60 text-gray-600 dark:text-gray-300 truncate"
      >
        {c ? display(c) : '—'}
      </div>
    );
  }
  return (
    <LovCombobox
      ariaLabel={ariaLabel}
      items={CATEGORIES} validItems={activeCategories()}
      getCode={code} getName={name} getDisplay={display}
      getBadge={(c) => (c.isDefault ? 'ברירת מחדל' : null)}
      value={value ?? ''} text=""
      onCommit={({ value: v }) => onChange(v === '' || v == null ? '' : Number(v))}
      placeholder="הקלד קטגוריה..."
      size={size} toneClass={toneClass}
    />
  );
}
