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
