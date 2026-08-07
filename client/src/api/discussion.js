import api from "./axios";

export const getDiscussions = async (problemId) => {
  const response = await api.get(`/discussions/problem/${problemId}`);
  return response.data;
};

export const postDiscussion = async ({ problem, body, parent }) => {
  const response = await api.post("/discussions", { problem, body, parent });
  return response.data;
};

export const deleteDiscussion = async (id) => {
  const response = await api.delete(`/discussions/${id}`);
  return response.data;
};
