import api from "./axios";

export const getProblemTestCases = async (problemIdOrSlug) => {
    const response = await api.get(`/testcases/problem/${problemIdOrSlug}`);
    return response.data;
};

export const createTestCase = async (data) => {
    const response = await api.post("/testcases", data);
    return response.data;
};

export const updateTestCase = async (id, data) => {
    const response = await api.put(`/testcases/${id}`, data);
    return response.data;
};

export const deleteTestCase = async (id) => {
    const response = await api.delete(`/testcases/${id}`);
    return response.data;
};
