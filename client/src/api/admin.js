import api from "./axios";

// Plagiarism review queue
export const getPlagiarismFlags = async (status) => {
  const response = await api.get("/admin/plagiarism", { params: status ? { status } : {} });
  return response.data;
};

export const reviewPlagiarismFlag = async (id, status) => {
  const response = await api.put(`/admin/plagiarism/${id}`, { status });
  return response.data;
};

// User management
export const getAdminUsers = async ({ page = 1, limit = 20, search = "" } = {}) => {
  const response = await api.get("/admin/users", { params: { page, limit, search } });
  return response.data;
};

export const setUserRole = async (id, role) => {
  const response = await api.put(`/admin/users/${id}/role`, { role });
  return response.data;
};

export const setUserBanned = async (id, banned) => {
  const response = await api.put(`/admin/users/${id}/ban`, { banned });
  return response.data;
};

export const deleteAdminUser = async (id) => {
  const response = await api.delete(`/admin/users/${id}`);
  return response.data;
};

// Analytics
export const getAdminAnalytics = async () => {
  const response = await api.get("/admin/analytics");
  return response.data;
};
