import api from "./axios";

export const getProfile = async () => {
  const response = await api.get("/users/profile");
  return response.data;
};

export const getLeaderboard = async ({ page = 1, limit = 20, search = "" } = {}) => {
  const response = await api.get("/users/leaderboard", {
    params: { page, limit, search: search || undefined },
  });
  return response.data;
};