import axios from "axios";

// Local dev: Vite (5173) and Express (5000) are different origins, so the
// API needs an explicit absolute URL. In production the standard deployment
// serves the client and reverse-proxies /api to the server from the SAME
// origin (see deploy/nginx.conf), so a relative path is both correct and
// avoids ever silently pointing at a stale/unrelated hostname if the env
// var isn't set. Override with VITE_API_URL for a split-domain deployment.
const isLocalDev = typeof window !== "undefined" && window.location.hostname.includes("localhost");

const API_URL = import.meta.env.VITE_API_URL || (isLocalDev ? "http://localhost:5000/api" : "/api");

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