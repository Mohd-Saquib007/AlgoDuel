import api from "./axios";

// Auth rides on the httpOnly session cookie (see api/axios.js) — no token
// needs to be threaded through here.
export const submitSolution = async (data) => {
    const response = await api.post("/submissions", data);
    return response.data;
};

export const getMySubmissions = async ({ problemId, page = 1, limit = 20 } = {}) => {
    const response = await api.get("/submissions/user/me", {
        params: { problemId, page, limit },
    });
    return response.data;
};

export const getSubmissionById = async (id) => {
    const response = await api.get(`/submissions/${id}`);
    return response.data;
};