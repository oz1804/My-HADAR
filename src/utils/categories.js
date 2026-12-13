import data from '../data/data.json';

// ==========================================
// קטגוריות רכש (ב-EBS: MTL_CATEGORIES בסט הקטגוריות Purchasing, CATEGORY_ID בשורת הדרישה)
// דרישה בלי קטגוריה לא נוצרת ב-ERP, ולכן לכל שורה יש קטגוריה:
// - פריט מהקטלוג: הקטגוריה של הפריט (נעולה בשורה, כמו ב-iProcurement)
// - שורה מהזמנת מסגרת: הקטגוריה של שורת ההסכם (ובלי קטגוריה שם - כללית)
// - פריט ללא מק"ט ושורת שירות: נבחרת מ-LOV, וברירת המחדל היא הקטגוריה הכללית
// ==========================================
export const CATEGORIES = data.purchasingCategories || [];
export const GENERAL_CATEGORY_ID = (CATEGORIES.find(c => c.isDefault) || CATEGORIES[0] || {}).id ?? null;

const todayIso = () => new Date().toISOString().slice(0, 10);

export const categoryById = (id) =>
  (id === null || id === undefined || id === '' ? null : CATEGORIES.find(c => String(c.id) === String(id)) || null);

export const isCategoryActive = (c, day = todayIso()) =>
  !!c && c.enabledFlag !== 'N' && (!c.endDate || String(c.endDate).slice(0, 10) >= day);

// הקטגוריות שאפשר לבחור ב-LOV (פעילות בלבד, הכללית ראשונה)
export const activeCategories = (day = todayIso()) =>
  CATEGORIES.filter(c => isCategoryActive(c, day)).sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0) || a.code.localeCompare(b.code));

export const categoryLabel = (id) => {
  const c = categoryById(id);
  return c ? `${c.code} - ${c.description}` : '';
};

export const itemCategoryId = (itemId) => {
  if (!itemId) return null;
  const item = (data.catalogItems || []).find(i => String(i.id) === String(itemId));
  return item?.categoryId ?? null;
};

const blanketLineCategoryId = (poLineId) => {
  if (!poLineId) return null;
  const line = (data.purchaseOrderLines || []).find(l => String(l.id) === String(poLineId));
  return line?.categoryId ?? null;
};

// קטגוריית ברירת המחדל לשורה חדשה
export const defaultCategoryFor = ({ itemId, blanketPoLineId } = {}) =>
  itemCategoryId(itemId) ?? blanketLineCategoryId(blanketPoLineId) ?? GENERAL_CATEGORY_ID;

// בשורה של פריט מהקטלוג הקטגוריה נקבעת לפי הפריט ולא ניתנת לשינוי
export const isCategoryLocked = (line) => !!line?.itemId && itemCategoryId(line.itemId) != null;

// שורה (בסל או בדרישה שמורה) שאין לה קטגוריה - מקבלת את ברירת המחדל. שורת קטלוג - תמיד הקטגוריה של הפריט
export const withCategory = (line) => {
  if (!line) return line;
  if (isCategoryLocked(line)) {
    const id = itemCategoryId(line.itemId);
    return String(line.categoryId) === String(id) ? line : { ...line, categoryId: id };
  }
  return line.categoryId === null || line.categoryId === undefined || line.categoryId === ''
    ? { ...line, categoryId: defaultCategoryFor(line) }
    : line;
};

// מצב הקטגוריה לוולידציה: EMPTY / NOT_FOUND / INACTIVE / VALID
export const categoryStatus = (id, day = todayIso()) => {
  if (id === null || id === undefined || id === '') return 'EMPTY';
  const c = categoryById(id);
  if (!c) return 'NOT_FOUND';
  return isCategoryActive(c, day) ? 'VALID' : 'INACTIVE';
};
