// ==========================================
// הקניין של הדרישה (מוצג בסבב המאשרים): כל שורה חייבת קניין (ולידציה LINE_BUYER_REQUIRED),
// ומבין הקניינים בשורות -
// - קניין שמופיע יותר מפעם אחת: זה שמופיע הכי הרבה פעמים
//   (תיקו בין כמה כאלה: זה שמופיע בשורה המאוחרת יותר)
// - אף קניין לא מופיע יותר מפעם אחת: הקניין של השורה האחרונה
// ==========================================
const hasBuyer = (l) => l && l.cancelFlag !== 'Y' && l.buyer != null && String(l.buyer).trim() !== '';

export const requisitionBuyerId = (lines = []) => {
  const withBuyer = lines.filter(hasBuyer);
  if (withBuyer.length === 0) return null;
  const counts = {};
  const lastIndex = {};
  withBuyer.forEach((l, i) => {
    const id = String(l.buyer);
    counts[id] = (counts[id] || 0) + 1;
    lastIndex[id] = i;
  });
  const max = Math.max(...Object.values(counts));
  if (max > 1) {
    return Object.keys(counts)
      .filter(id => counts[id] === max)
      .sort((a, b) => lastIndex[b] - lastIndex[a])[0];
  }
  return String(withBuyer[withBuyer.length - 1].buyer);
};
