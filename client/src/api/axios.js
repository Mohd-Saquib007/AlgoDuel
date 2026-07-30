import axios from "axios";

// Automatically detect production vs local environment
const isProduction = typeof window !== "undefined" && !window.location.hostname.includes("localhost");

const API_URL = import.meta.env.VITE_API_URL || 
  (isProduction 
    ? "https://algoduel-server.onrender.com/api" 
    : "http://localhost:5000/api");

const api = axios.create({
    baseURL: API_URL,
    headers: {
        "Content-Type": "application/json",
    },
    withCredentials: true,
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem("token");
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

export default api;