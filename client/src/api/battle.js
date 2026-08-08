import api from "./axios";

export const getActiveBattles = async () => {
  const response = await api.get("/battles/active");
  return response.data;
};

export const getMyBattleHistory = async (limit = 10) => {
  const response = await api.get("/battles/history", { params: { limit } });
  return response.data;
};
