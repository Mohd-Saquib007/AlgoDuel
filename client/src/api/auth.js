import api from "./axios";

// ✅ Relative path allows 'api' (axios.js) to attach the production Render URL automatically
export const register = async (userData) => {
    const response = await api.post("/auth/register", userData);
    return response.data;
};

export const login = async (credentials) => {
    const response = await api.post("/auth/login", credentials);
    return response.data;
};

export const getMe = async () => {
    const response = await api.get("/auth/me");
    return response.data;
};

export const logout = async () => {
    const response = await api.post("/auth/logout");
    return response.data;
};

export const getOAuthStatus = async () => {
    const response = await api.get("/auth/oauth/status");
    return response.data;
};

// OAuth is a real browser redirect flow, not an API call — these just
// build the URL the button should navigate to.
export const oauthUrl = (provider) => `${api.defaults.baseURL}/auth/${provider}`;