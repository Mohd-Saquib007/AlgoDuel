import api from "./axios";

export const getProblems = async () => {
    const response = await api.get("/problems");
    return response.data;
};

// NOTE: despite the name, /problems/:slug is slug-keyed, not id-keyed — kept
// as-is for backward compatibility with existing callers.
export const getProblemById = async (id) => {
    const response = await api.get(`/problems/${id}`);
    return response.data;
};

export const getEditorial = async (slug) => {
    const response = await api.get(`/problems/${slug}/editorial`);
    return response.data;
};

export const getDailyProblem = async () => {
    const response = await api.get("/problems/daily");
    return response.data;
};

// --- Admin ---
export const getProblemBySlug = async (slug) => {
    const response = await api.get(`/problems/${slug}`);
    return response.data;
};

export const createProblem = async (data) => {
    const response = await api.post("/problems", data);
    return response.data;
};

export const updateProblem = async (id, data) => {
    const response = await api.put(`/problems/${id}`, data);
    return response.data;
};

export const deleteProblem = async (id) => {
    const response = await api.delete(`/problems/${id}`);
    return response.data;
};