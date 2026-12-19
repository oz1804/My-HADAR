import data from '../../data/data.json';

// שם ארגון מלאי לתצוגה: "מנו\"ר (M1)"
export const orgText = (orgId) => {
  const org = (data.inventoryOrganizations || []).find(o => String(o.id) === String(orgId));
  return org ? `${org.name} (${org.code})` : '';
};
