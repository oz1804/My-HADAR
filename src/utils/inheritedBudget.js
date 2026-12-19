// ==========================================
// סעיף תקציבי לשורה חדשה: אם בסל יש שורה עם חלוקה אחת בלבד, השורה החדשה מקבלת את הסעיף שלה
// (פרויקט, משימה, סוג הוצאה, יחידה מממנת) - לפני ברירות המחדל של הכותרת / המשתמש.
// - כמה שורות כאלה: השורה האחרונה בסל (שנוספה אחרונה). שורה מפוצלת לכמה חלוקות לא נחשבת.
// - בעריכת דרישה שאושרה: אם אין שורה מתאימה בסל, נבדקות גם השורות המאושרות (הנעולות).
// - שורה חדשה למלאי: רק פרויקט ומשימה (בלי סוג הוצאה ויחידה מממנת).
// - שורת המקור למלאי ושורה חדשה להוצאה: פרויקט ומשימה מהמקור, סוג הוצאה ויחידה מממנת מברירות המחדל.
// ==========================================

const EXPENSE_FIELDS = ['expenditureTypeId', 'expenditureOrgId'];

const lastSingleDistLine = (lines = []) =>
  [...lines].reverse().find(l => l && l.cancelFlag !== 'Y' && (l.distributions || []).length === 1);

// השורה שממנה יילקח הסעיף (או null)
export const inheritedBudgetSource = (lines = [], lockedLines = []) => {
  const line = lastSingleDistLine(lines) || lastSingleDistLine(lockedLines);
  return line ? { line, dist: line.distributions[0] } : null;
};

// הסעיף לשורה חדשה עם יעד destinationType.
// fallback = מה שהשורה הייתה מקבלת בלי ירושה (ערכי הכותרת / המשתמש)
export const budgetForNewLine = (source, destinationType, fallback = {}) => {
  const isInventory = destinationType === 'Inventory';
  if (!source) {
    return {
      projectId: fallback.projectId || '',
      taskId: fallback.taskId || '',
      expenditureTypeId: isInventory ? '' : (fallback.expenditureTypeId || ''),
      expenditureOrgId: isInventory ? '' : (fallback.expenditureOrgId || '')
    };
  }
  const { line, dist } = source;
  const sourceIsExpense = line.destinationType !== 'Inventory';
  const lov = dist.lovText || {};
  const lovText = {};
  ['projectId', 'taskId'].forEach(f => { if (lov[f]) lovText[f] = lov[f]; });

  let expenditureTypeId = '';
  let expenditureOrgId = '';
  if (!isInventory) {
    if (sourceIsExpense) {
      expenditureTypeId = dist.expenditureTypeId || '';
      expenditureOrgId = dist.expenditureOrgId || '';
      EXPENSE_FIELDS.forEach(f => { if (lov[f]) lovText[f] = lov[f]; });
    } else {
      expenditureTypeId = fallback.expenditureTypeId || '';
      expenditureOrgId = fallback.expenditureOrgId || '';
    }
  }
  return {
    projectId: dist.projectId || '',
    taskId: dist.taskId || '',
    expenditureTypeId,
    expenditureOrgId,
    lovText
  };
};

// שורה חדשה שכבר נבנתה עם ברירות המחדל: אם יש שורת מקור - החלוקה (היחידה) שלה מקבלת את הסעיף של המקור
export const withInheritedBudget = (newLine, lines = [], lockedLines = []) => {
  const source = inheritedBudgetSource(lines, lockedLines);
  const dists = newLine.distributions || [];
  if (!source || dists.length !== 1) return newLine;
  const budget = budgetForNewLine(source, newLine.destinationType, dists[0]);
  return { ...newLine, distributions: [{ ...dists[0], ...budget }] };
};

// ==========================================
// רמז "השורה הקודמת מפוצלת": שורה חדשה שנוספה כשהשורה האחרונה בסל מפוצלת לכמה חלוקות
// מסומנת (splitHint), ובסל מוצע להחיל עליה את הפיצול. כלל הירושה עצמו לא משתנה.
// ==========================================

// השורה האחרונה בסל (לא מבוטלת), אם היא מפוצלת לכמה חלוקות
export const lastLineIfSplit = (lines = []) => {
  const last = [...lines].reverse().find(l => l && l.cancelFlag !== 'Y');
  return last && (last.distributions || []).length > 1 ? last : null;
};

// שורה חדשה לסל: הסעיף בירושה + סימון הרמז (מאיזו שורה הגיע הסעיף, ואיזו שורה מפוצלת)
export const prepareNewCartLine = (newLine, lines = [], lockedLines = [], { inheritBudget = true } = {}) => {
  const source = inheritBudget ? inheritedBudgetSource(lines, lockedLines) : null;
  const line = inheritBudget ? withInheritedBudget(newLine, lines, lockedLines) : newLine;
  const split = lastLineIfSplit(lines);
  return {
    ...line,
    inheritedFromLineId: source && lines.includes(source.line) ? source.line.id : null,
    splitHint: split ? { sourceLineId: split.id } : null
  };
};

// מה להציג ברמז של שורה (או null אם אין מה להציג)
export const splitHintFor = (line, lines = []) => {
  if (!line?.splitHint || (line.distributions || []).length > 1) return null;
  const sourceIndex = lines.findIndex(l => l.id === line.splitHint.sourceLineId);
  if (sourceIndex < 0) return null;
  const source = lines[sourceIndex];
  const distCount = (source.distributions || []).length;
  if (distCount < 2) return null;
  const inheritedIndex = line.inheritedFromLineId != null ? lines.findIndex(l => l.id === line.inheritedFromLineId) : -1;
  const qty = Number(line.quantity) || 0;
  return {
    sourceLineId: source.id,
    sourceNumber: sourceIndex + 1,
    distCount,
    inheritedNumber: inheritedIndex >= 0 ? inheritedIndex + 1 : null,
    // ביחידות שלמות אי אפשר לפצל כמות קטנה ממספר החלוקות
    quantityTooSmall: line.uom === 'EA' && qty < distCount,
    quantity: qty
  };
};

// טקסט נוסף להודעת "נוסף לסל" כשהשורה הקודמת מפוצלת
export const splitToastDetail = (lines = []) => {
  const split = lastLineIfSplit(lines);
  return split
    ? `השורה הקודמת בסל מפוצלת ל-${split.distributions.length} חלוקות. אפשר להחיל את החלוקה שלה על הפריט מתוך הסל.`
    : undefined;
};
