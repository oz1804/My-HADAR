import { respond } from './storage';
import { switchable, isLive } from './apiConfig';
import { api } from './apiClient';
import { ENDPOINTS } from './endpoints';
import { buildStagingMonitor } from '../utils/stagingMonitor';

const E = ENDPOINTS.requisitionStaging;

// ==========================================
// מחזור החיים של דרישה בדרך ל-EBS (טבלת ה-staging והקונקרנט)
// - בנתוני הדמו: הסטטוסים מתקדמים בדפדפן ע"י "קונקרנט דמו" (useAppData), ויש לו כלי בניהול המערכת
// - מול ה-API: הקונקרנט רץ ב-EBS. הכלי והריצה האוטומטית בדפדפן לא קיימים, ונשאר רק מעקב התמיכה
// ==========================================
export const isDemoConcurrent = () => !isLive('requisitionStaging');

// מעקב התמיכה (קריאה בלבד): שגיאות, סבב שלא הופעל, לטיפול התמיכה, ודרישות שנתקעו בתור
const mockGetMonitor = ({ requisitions = [] } = {}) => respond(buildStagingMonitor(requisitions));

export const getStagingMonitor = switchable('requisitionStaging', mockGetMonitor, () => api.get(E.monitor));
