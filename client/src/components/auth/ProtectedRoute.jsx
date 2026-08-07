import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#1E1E1E]">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-transparent border-t-[#A3FF12]" />
      </div>
    );
  }

  if (!isAuthenticated) {
    // Redirect unauthenticated guests to login while preserving their target path history
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

export default ProtectedRoute;
