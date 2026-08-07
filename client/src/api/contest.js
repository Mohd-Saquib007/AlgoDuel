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
