import api from "./axios";

export const getActiveBattles = async () => {
  const response = await api.get("/battles/active");
  return response.data;
};
