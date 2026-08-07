import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
} from "react";
import { getMe, login as apiLogin, register as apiRegister, logout as apiLogout } from "../api/auth";

const AuthContext = createContext(null);

const initialState = {
  user: null,
  isAuthenticated: false,
  loading: true,
};

function authReducer(state, action) {
  switch (action.type) {
    case "SET_USER":
      return { user: action.payload, isAuthenticated: !!action.payload, loading: false };
    case "CLEAR_USER":
      return { user: null, isAuthenticated: false, loading: false };
    default:
      return state;
  }
}

export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(authReducer, initialState);

  const refetch = useCallback(async () => {
    try {
      const data = await getMe();
      dispatch({ type: "SET_USER", payload: data.user });
      return data.user;
    } catch {
      dispatch({ type: "CLEAR_USER" });
      return null;
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  // Auth is a cookie the browser manages — login/register just need to tell
  // the context who's now signed in, no token bookkeeping on this side.
  const login = useCallback(async (credentials) => {
    const data = await apiLogin(credentials);
    dispatch({ type: "SET_USER", payload: data.user });
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await apiRegister(payload);
    dispatch({ type: "SET_USER", payload: data.user });
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } finally {
      dispatch({ type: "CLEAR_USER" });
    }
  }, []);

  return (
    <AuthContext.Provider value={{ ...state, login, register, logout, refetch }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
