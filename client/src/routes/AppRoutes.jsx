import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Execution Provider
import { ExecutionProvider } from "../context/ExecutionContext";

// Pages
import LandingPage from "../pages/Landing/LandingPage";
import Login from "../pages/Auth/Login";
import Register from "../pages/Auth/Register";
import Dashboard from "../pages/Dashboard/Dashboard";
import Problems from "../pages/Problems/Problems";
import ProblemDetails from "../pages/Problems/ProblemDetails";
import Workspace from "../pages/Workspace/Workspace";
import BattleHome from "../pages/Battle/BattleHome";
import BattleQueue from "../pages/Battle/BattleQueue";
import BattleFound from "../pages/Battle/BattleFound";
import BattleRoom from "../pages/Battle/BattleRoom";
import BattleResult from "../pages/Battle/BattleResult";
import SpectateBattle from "../pages/Battle/SpectateBattle";
import ProfilePage from "../pages/Profile/Profile";
import Leaderboard from "../pages/Leaderboard/Leaderboard";
import Contests from "../pages/Contest/Contests";
import ContestDetails from "../pages/Contest/ContestDetails";
import ContestWorkspace from "../pages/Contest/ContestWorkspace";
import Tournaments from "../pages/Tournament/Tournaments";
import TournamentDetails from "../pages/Tournament/TournamentDetails";
import TournamentArena from "../pages/Tournament/TournamentArena";
import AdminLayout from "../pages/Admin/AdminLayout";
import AdminProblems from "../pages/Admin/AdminProblems";
import AdminProblemForm from "../pages/Admin/AdminProblemForm";
import AdminContests from "../pages/Admin/AdminContests";
import AdminContestForm from "../pages/Admin/AdminContestForm";
import AdminTournaments from "../pages/Admin/AdminTournaments";
import AdminTournamentForm from "../pages/Admin/AdminTournamentForm";
import AdminPlagiarism from "../pages/Admin/AdminPlagiarism";
import AdminUsers from "../pages/Admin/AdminUsers";
import AdminAnalytics from "../pages/Admin/AdminAnalytics";

// Layout & Security
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import ProtectedRoute from "../components/auth/ProtectedRoute";
import AdminRoute from "../components/auth/AdminRoute";

const MainLayout = ({ children }) => (
  <div className="flex min-h-screen flex-col bg-[#1E1E1E]">
    <Navbar />
    <main className="flex-1 pt-20">{children}</main>
    <Footer />
  </div>
);

function AppRoutes() {
  const { isAuthenticated, loading } = useAuth();
  const isLoggedIn = !loading && isAuthenticated;

  return (
    <BrowserRouter>
      <Routes>
        {/* PUBLIC GUEST ROUTES */}
        <Route 
          path="/" 
          element={
            <div className="flex min-h-screen flex-col bg-[#0A0A0A]">
              <Navbar />
              <main className="flex-1 pt-20"><LandingPage /></main>
              <Footer />
            </div>
          }
        />
        
        <Route path="/login" element={isLoggedIn ? <Navigate to="/dashboard" replace /> : <Login />} />
        <Route path="/register" element={isLoggedIn ? <Navigate to="/dashboard" replace /> : <Register />} />

        {/* SECURE PROTECTED ROUTES */}
        <Route path="/dashboard" element={<ProtectedRoute><MainLayout><Dashboard /></MainLayout></ProtectedRoute>} />
        <Route path="/problems" element={<ProtectedRoute><MainLayout><Problems /></MainLayout></ProtectedRoute>} />
        <Route path="/problems/:id" element={<ProtectedRoute><MainLayout><ProblemDetails /></MainLayout></ProtectedRoute>} />
        
        <Route path="/battle" element={<ProtectedRoute><MainLayout><BattleHome /></MainLayout></ProtectedRoute>} />
        <Route path="/battle/queue" element={<ProtectedRoute><MainLayout><BattleQueue /></MainLayout></ProtectedRoute>} />
        <Route path="/battle/found" element={<ProtectedRoute><MainLayout><BattleFound /></MainLayout></ProtectedRoute>} />
        
        {/* 🟢 FULLSCREEN ISOLATED WORKSPACE: No MainLayout wrapper to prevent screen height clipping */}
        <Route 
          path="/battle/room" 
          element={
            <ProtectedRoute>
              <ExecutionProvider>
                <BattleRoom />
              </ExecutionProvider>
            </ProtectedRoute>
          } 
        />
        
        <Route path="/battle/result" element={<ProtectedRoute><MainLayout><BattleResult /></MainLayout></ProtectedRoute>} />
        <Route path="/battle/spectate/:roomId" element={<ProtectedRoute><MainLayout><SpectateBattle /></MainLayout></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><MainLayout><ProfilePage /></MainLayout></ProtectedRoute>} />
        <Route path="/leaderboard" element={<ProtectedRoute><MainLayout><Leaderboard /></MainLayout></ProtectedRoute>} />
        <Route path="/contests" element={<ProtectedRoute><MainLayout><Contests /></MainLayout></ProtectedRoute>} />
        <Route path="/contests/:slug" element={<ProtectedRoute><MainLayout><ContestDetails /></MainLayout></ProtectedRoute>} />

        <Route path="/tournaments" element={<ProtectedRoute><MainLayout><Tournaments /></MainLayout></ProtectedRoute>} />
        <Route path="/tournaments/:slug" element={<ProtectedRoute><MainLayout><TournamentDetails /></MainLayout></ProtectedRoute>} />

        {/* WORKSPACE ROUTES */}
        <Route path="/workspace/:problemSlug" element={<ProtectedRoute><Workspace /></ProtectedRoute>} />
        <Route path="/contests/:slug/workspace" element={<ProtectedRoute><ContestWorkspace /></ProtectedRoute>} />
        <Route path="/tournaments/:slug/arena" element={<ProtectedRoute><TournamentArena /></ProtectedRoute>} />

        {/* ADMIN PANEL */}
        <Route path="/admin" element={<AdminRoute><AdminLayout /></AdminRoute>}>
          <Route index element={<Navigate to="/admin/analytics" replace />} />
          <Route path="analytics" element={<AdminAnalytics />} />
          <Route path="problems" element={<AdminProblems />} />
          <Route path="problems/new" element={<AdminProblemForm />} />
          <Route path="problems/:slug/edit" element={<AdminProblemForm />} />
          <Route path="contests" element={<AdminContests />} />
          <Route path="contests/new" element={<AdminContestForm />} />
          <Route path="contests/:id/edit" element={<AdminContestForm />} />
          <Route path="tournaments" element={<AdminTournaments />} />
          <Route path="tournaments/new" element={<AdminTournamentForm />} />
          <Route path="tournaments/:id/edit" element={<AdminTournamentForm />} />
          <Route path="plagiarism" element={<AdminPlagiarism />} />
          <Route path="users" element={<AdminUsers />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default AppRoutes;