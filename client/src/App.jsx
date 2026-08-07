import { Toaster } from "react-hot-toast";
import { AuthProvider } from "./context/AuthContext";
import { SocketProvider } from "./context/SocketContext";
import ErrorBoundary from "./components/ErrorBoundary";
import AppRoutes from "./routes/AppRoutes";

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SocketProvider>
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                background: "#141414",
                color: "#f5f5f5",
                border: "1px solid rgba(255,255,255,0.1)",
                fontSize: "0.875rem",
              },
              success: { iconTheme: { primary: "#A3FF12", secondary: "#141414" } },
            }}
          />
          <AppRoutes />
        </SocketProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
