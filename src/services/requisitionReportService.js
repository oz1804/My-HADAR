import { respond } from './storage';
import { switchable } from './apiConfig';
import { api } from './apiClient';
import { ENDPOINTS } from './endpoints';
import { buildReportRows } from '../utils/requisitionReport';

const E = ENDPOINTS.requisitionReport;

// ==========================================
// דוח בקרה ומעקב אחרי דרישות רכש
// בנתוני הדמו: השורות נבנות מכל הדרישות שבמערכת (requisitions). מול ה-API: השרת מחזיר את השורות
// מ-EBS (PO_REQUISITION_* + PO_* + WIP_ENTITIES), באותו מבנה, רק למי שיש לו הרשאה לדוח
// ==========================================
// מי רשאי לצפות: toolLinks.requiredRoles ב-data.json (UMX|HADAR_REQ_REPORT ומנהלי המערכת), דרך utils/toolAccess.js

const mockGetRows = ({ requisitions = [] } = {}) => respond(buildReportRows(requisitions));

export const getRequisitionReportRows = switchable('requisitionReport', mockGetRows, () => api.get(E.rows));
