import api from "./axios";

export const getTournaments = async () => {
  const response = await api.get("/tournaments");
  return response.data;
};

export const getTournamentBySlug = async (slug) => {
  const response = await api.get(`/tournaments/${slug}`);
  return response.data;
};

export const getTournamentLeaderboard = async (slug) => {
  const response = await api.get(`/tournaments/${slug}/leaderboard`);
  return response.data;
};

export const joinTournament = async (slug) => {
  const response = await api.post(`/tournaments/${slug}/join`);
  return response.data;
};

export const getTournamentActiveMatches = async (slug) => {
  const response = await api.get(`/tournaments/${slug}/active-matches`);
  return response.data;
};

// --- Admin ---
export const getTournamentById = async (id) => {
  const response = await api.get(`/tournaments/admin/${id}`);
  return response.data;
};

export const createTournament = async (data) => {
  const response = await api.post("/tournaments", data);
  return response.data;
};

export const updateTournament = async (id, data) => {
  const response = await api.put(`/tournaments/${id}`, data);
  return response.data;
};

export const deleteTournament = async (id) => {
  const response = await api.delete(`/tournaments/${id}`);
  return response.data;
};
