import data from '../data/data.json';

// ==========================================
// הרשאה לכלים: כלי עם requiredRoles (ב-toolLinks) פתוח רק למי שיש לו אחד מתפקידי ה-UMX האלה.
// משמש גם לתפריט "כלים" וגם למסך עצמו (כדי שלא ייפתח בניווט ישיר)
// ==========================================
export const toolAllowed = (tool, roles = []) =>
  !tool?.requiredRoles?.length || tool.requiredRoles.some(code => roles.some(r => r.code === code));

export const viewAllowed = (view, roles = []) => {
  const tool = (data.toolLinks || []).find(t => t.view === view);
  return !tool || toolAllowed(tool, roles);
};
