import data from '../data/data.json';
import { isActiveOn } from './validationScreens';

// ==========================================
// פרויקטים לפי ארגוני מלאי - לרשימת הפרויקטים (LOV) ולעדכון קבוצתי
// ==========================================

export const INVENTORY_EXPENDITURE_TYPE_ID = 4;   // סוג ההוצאה שמאפשר רכש למלאי
export const PROJECT_NOT_IN_ORG_RULE_ID = 8;       // ולידציית המערכת "פרויקט לא מוגדר בארגון המלאי"

const inOrg = (project, orgId) => (project?.inventoryOrgIds || []).map(Number).includes(Number(orgId));

// הפרויקט מוגדר בכל ארגוני המלאי שברשימה
export const isInAllOrgs = (project, orgIds = []) => orgIds.every(o => inOrg(project, o));

// הפרויקטים לבחירה. match='all' - רק פרויקטים שמוגדרים בכל הארגונים (חיתוך);
// match='any' - פרויקטים מכל אחד מהארגונים (איחוד), כשהמשותפים לכולם ראשונים
export const projectChoices = (orgIds = [], { isInventory = false, match = 'all' } = {}) => {
  const base = (data.projects || []).filter(p =>
    isActiveOn(p) && (!isInventory || (p.allowedExpenditureTypeIds || []).includes(INVENTORY_EXPENDITURE_TYPE_ID))
  );
  if (!orgIds.length) return base;
  if (match !== 'any') return base.filter(p => isInAllOrgs(p, orgIds));
  const inAny = base.filter(p => orgIds.some(o => inOrg(p, o)));
  return [...inAny.filter(p => isInAllOrgs(p, orgIds)), ...inAny.filter(p => !isInAllOrgs(p, orgIds))];
};

export const orgCode = (orgId) => (data.inventoryOrganizations || []).find(o => String(o.id) === String(orgId))?.code ?? String(orgId);

// "M1, 36 ו-39"
export const joinHe = (items = []) => (items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ו-${items[items.length - 1]}`);
