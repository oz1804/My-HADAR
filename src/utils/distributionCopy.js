import data from '../data/data.json';

// ==========================================
// החלת שורות החלוקה של שורה אחת על שורות אחרות בסל.
// - ההעתקה לפי אחוזים: 50% / 50% בשורה עם כמות 4 → 2 + 2. סכום הכמויות תמיד שווה לכמות של שורת היעד.
// - יחידה שלמה (EA): עיגול לפי "השארית הגדולה". חלוקה שיוצאת בכמות 0 לא נוצרת (ומסומנת בחלון).
// - נשמרים: פרויקט, משימה, סוג הוצאה, יחידה מממנת (והטקסט שהוקלד ולא זוהה - כדי שיוצג כשגיאה גם ביעד).
// - שורת יעד למלאי: בלי סוג הוצאה ויחידה מממנת (כמו בעדכון הקבוצתי).
// - החלוקות הקיימות בשורת היעד מוחלפות.
// ==========================================

const EXPENSE_TEXT_FIELDS = ['expenditureTypeId', 'expenditureOrgId'];
const withoutExpenseText = (lovText = {}) => {
  const next = { ...lovText };
  EXPENSE_TEXT_FIELDS.forEach(f => delete next[f]);
  return next;
};

const isWholeUnit = (line) => line.uom === 'EA';
const round4 = (n) => Math.round(n * 10000) / 10000;

// האם החלוקה של השורה מאוזנת (סכום הכמויות = כמות השורה) - אפשר להעתיק רק חלוקה מאוזנת
export const distributionBalance = (line) => {
  const dists = line?.distributions || [];
  const allocated = round4(dists.reduce((s, d) => s + (Number(d.quantity) || 0), 0));
  const quantity = Number(line?.quantity) || 0;
  return { allocated, quantity, balanced: dists.length > 0 && allocated === round4(quantity) };
};

// אחוז כל חלוקה במקור (לפי הכמויות, כדי שסכום האחוזים יהיה בדיוק 100)
const sourceShares = (source) => {
  const dists = source.distributions || [];
  const total = dists.reduce((s, d) => s + (Number(d.quantity) || 0), 0);
  if (total > 0) return dists.map(d => (Number(d.quantity) || 0) / total);
  const pctTotal = dists.reduce((s, d) => s + (Number(d.percentage) || 0), 0) || 1;
  return dists.map(d => (Number(d.percentage) || 0) / pctTotal);
};

// הכמויות בשורת היעד
const targetQuantities = (shares, quantity, whole) => {
  if (!whole) {
    const raw = shares.map(s => round4(s * quantity));
    const diff = round4(quantity - raw.reduce((a, b) => a + b, 0));
    raw[raw.length - 1] = round4(raw[raw.length - 1] + diff);
    return raw;
  }
  // שיטת השארית הגדולה: כל חלוקה מקבלת את החלק השלם, והיחידות שנשארו הולכות לשאריות הגדולות
  const exact = shares.map(s => s * quantity);
  const base = exact.map(Math.floor);
  let left = quantity - base.reduce((a, b) => a + b, 0);
  exact
    .map((v, i) => ({ i, rem: v - base[i] }))
    .sort((a, b) => b.rem - a.rem || a.i - b.i)
    .forEach(({ i }) => { if (left > 0) { base[i] += 1; left -= 1; } });
  return base;
};

// תצוגה מקדימה לחלון: כמה חלוקות ייווצרו בשורת היעד, וכמה לא (כמות 0)
export const previewCopy = (source, target) => {
  const shares = sourceShares(source);
  const quantity = Number(target.quantity) || 0;
  const qtys = targetQuantities(shares, quantity, isWholeUnit(target));
  const created = quantity > 0 ? qtys.filter(q => q > 0).length : shares.length;
  return {
    created,
    dropped: shares.length - created,
    replaces: (target.distributions || []).length,
    inventory: target.destinationType === 'Inventory'
  };
};

// שורות החלוקה החדשות לשורת היעד
export const copyDistributionsTo = (source, target, makeId = () => Date.now() + Math.random()) => {
  const srcDists = source.distributions || [];
  const shares = sourceShares(source);
  const quantity = Number(target.quantity) || 0;
  const qtys = targetQuantities(shares, quantity, isWholeUnit(target));
  const price = Number(target.unitPrice) || 0;
  const rate = Number(target.rate) || 1;
  const isExpense = target.destinationType !== 'Inventory';

  return srcDists
    .map((d, i) => ({ d, qty: qtys[i], share: shares[i] }))
    // בשורה עם כמות - חלוקה שיצאה 0 לא נוצרת. בשורה בלי כמות - נשמרים האחוזים
    .filter(({ qty }) => quantity <= 0 || qty > 0)
    .map(({ d, qty, share }) => ({
      id: makeId(),
      quantity: qty,
      percentage: quantity > 0 ? round4((qty / quantity) * 100) : round4(share * 100),
      functionalAmount: round4(qty * price * rate),
      projectId: d.projectId || '',
      taskId: d.taskId || '',
      expenditureTypeId: isExpense ? (d.expenditureTypeId || '') : '',
      expenditureOrgId: isExpense ? (d.expenditureOrgId || '') : '',
      lovText: isExpense ? { ...(d.lovText || {}) } : withoutExpenseText(d.lovText)
    }));
};

// תיאור קצר של חלוקה לחלון (פרויקט / משימה / סוג הוצאה)
export const describeDistribution = (d) => {
  const project = (data.projects || []).find(p => String(p.id) === String(d.projectId));
  const task = (data.tasks || []).find(t => String(t.id) === String(d.taskId));
  const expType = (data.expenditureTypes || []).find(e => String(e.id) === String(d.expenditureTypeId));
  const parts = [
    project ? `${project.projectCode} ${project.projectName}` : (d.lovText?.projectId ? `${d.lovText.projectId} (לא זוהה)` : 'ללא פרויקט'),
    task ? `${task.taskCode} ${task.taskName}` : (d.lovText?.taskId ? `${d.lovText.taskId} (לא זוהה)` : null),
    expType ? expType.name : null
  ];
  return parts.filter(Boolean).join(' · ');
};
