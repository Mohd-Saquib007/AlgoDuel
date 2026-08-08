import { NavLink, Outlet } from "react-router-dom";
import { Code2, Trophy, Swords, ShieldCheck, BarChart3, ShieldAlert, Users } from "lucide-react";

const NAV_ITEMS = [
  { to: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/admin/problems", label: "Problems", icon: Code2 },
  { to: "/admin/contests", label: "Contests", icon: Trophy },
  { to: "/admin/tournaments", label: "Tournaments", icon: Swords },
  { to: "/admin/plagiarism", label: "Plagiarism", icon: ShieldAlert },
  { to: "/admin/users", label: "Users", icon: Users },
];

function AdminLayout() {
  return (
    <div className="min-h-screen bg-[#1E1E1E] text-white flex">
      <aside className="hidden w-60 shrink-0 border-r border-white/10 bg-[#141414] p-5 md:block">
        <div className="mb-8 flex items-center gap-2 px-2">
          <ShieldCheck size={20} className="text-[#A3FF12]" />
          <span className="text-sm font-black uppercase tracking-widest text-white">Admin Panel</span>
        </div>
        <nav className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                  isActive ? "bg-[#A3FF12] text-black" : "text-gray-300 hover:bg-white/5 hover:text-white"
                }`
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex-1 min-w-0">
        {/* Mobile top nav — sidebar collapses below md */}
        <nav className="flex gap-2 overflow-x-auto border-b border-white/10 bg-[#141414] p-3 md:hidden">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  isActive ? "bg-[#A3FF12] text-black" : "text-gray-300 bg-white/5"
                }`
              }
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </nav>

        <main className="p-6 md:p-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default AdminLayout;
