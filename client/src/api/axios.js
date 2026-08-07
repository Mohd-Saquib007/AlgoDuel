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
    // Auth is an httpOnly cookie set by the server — the browser attaches it
    // automatically on same-site/allowed-origin requests, no manual token
    // handling needed here.
    withCredentials: true,
});

export default api;