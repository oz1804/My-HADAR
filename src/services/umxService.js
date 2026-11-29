import data from '../data/data.json';
import { isEffective, respond, todayIso } from './storage';
import { switchable } from './apiConfig';
import { api } from './apiClient';
import { ENDPOINTS } from './endpoints';

const E = ENDPOINTS.umx;

// ==========================================
// תפקידי UMX ושיוכי משתמשים (מקביל ל-WF_ROLES / WF_USER_ROLES ב-EBS)
// ==========================================
export const ADMIN_ROLE = 'UMX|HADAR_ADMIN';

const activeAssignments = (date) =>
  (data.userRoleAssignments || []).filter(a => isEffective(a, date));

// התפקידים הפעילים של משתמש
const mockGetUserRoles = (userId, date = todayIso()) => {
  const codes = activeAssignments(date).filter(a => String(a.userId) === String(userId)).map(a => a.roleCode);
  return respond((data.umxRoles || []).filter(r => codes.includes(r.code) && isEffective(r, date)));
};

export const hasRole = (roles, roleCode) => (roles || []).some(r => r.code === roleCode);

// ==========================================
// המתג: נתוני דמו או API (apiConfig.js). מול ה-API - התפקידים של המשתמש המחובר (מה-session)
// ==========================================
export const getUserRoles = switchable('umx', mockGetUserRoles, () => api.get(E.myRoles));
