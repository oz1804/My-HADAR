import data from '../data/data.json';
import { respond } from './storage';
import { switchable } from './apiConfig';
import { api } from './apiClient';
import { ENDPOINTS } from './endpoints';

const E = ENDPOINTS.approvalConfig;

// ==========================================
// הגדרות סבב האישורים (מקביל ל-AME: קבוצות מאשרים, חוקים ותנאים)
// בשלב זה נטענות מ-data.json; בשלב מסכי הניהול - יישמרו ויעודכנו דרך השירות הזה
// ==========================================
const mockGetApprovalConfig = () => respond({
  umxRoles: data.umxRoles || [],
  userRoleAssignments: data.userRoleAssignments || [],
  itemClassifications: data.itemClassifications || [],
  approverGroups: data.approverGroups || [],
  approvalRules: data.approvalRules || [],
  // startDate / endDate - כמו FND_USER: משתמש שעזב את הארגון לא נמשך מקבוצות המאשרים
  users: data.users.map(({ id, username, firstName, lastName, job, startDate, endDate }) => ({ id, username, firstName, lastName, job, startDate, endDate })),
  buyers: data.buyers || [],
  inventoryOrganizations: data.inventoryOrganizations || [],
  // אנשי מפתח בפרויקט (כמו Key Members ב-EBS Projects) - לחוקים שמושכים מאשר מהפרויקט
  projects: (data.projects || []).map(({ id, projectCode, projectName, primaryPlannerUserId }) => ({ id, projectCode, projectName, primaryPlannerUserId })),
  catalogItems: (data.catalogItems || []).map(({ id, hasMemory, hasRadiation, isClassified, hasAcidBattery }) => ({ id, hasMemory, hasRadiation, isClassified, hasAcidBattery }))
});

// ==========================================
// המתג: נתוני דמו או API (apiConfig.js)
// ==========================================
export const getApprovalConfig = switchable('approvalConfig', mockGetApprovalConfig, () => api.get(E.get));
