import api from "./axios";

export const getContests = async () => {
  const response = await api.get("/contests");
  return response.data;
};

export const getContestBySlug = async (slug) => {
  const response = await api.get(`/contests/${slug}`);
  return response.data;
};

export const getContestScoreboard = async (slug) => {
  const response = await api.get(`/contests/${slug}/scoreboard`);
  return response.data;
};

// --- Admin ---
export const getContestById = async (id) => {
  const response = await api.get(`/contests/admin/${id}`);
  return response.data;
};

export const createContest = async (data) => {
  const response = await api.post("/contests", data);
  return response.data;
};

export const updateContest = async (id, data) => {
  const response = await api.put(`/contests/${id}`, data);
  return response.data;
};

export const deleteContest = async (id) => {
  const response = await api.delete(`/contests/${id}`);
  return response.data;
};
