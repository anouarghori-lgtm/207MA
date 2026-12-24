import { Home, LayoutDashboard, UserRound, UserRoundCog } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

const roles = [
  { label: "الزبون", path: "/", icon: UserRound },
  { label: "السائق", path: "/driver", icon: UserRoundCog },
  { label: "الإدارة", path: "/admin", icon: LayoutDashboard },
];

const RoleNav = () => {
  const { pathname } = useLocation();
  const isHome = pathname === "/";

  return <header dir="rtl" className="relative z-[800] border-b-2 border-[#B8860B] bg-[#F5F2EB] px-3 py-2 font-sans text-[#111111] shadow-sm">
    <nav aria-label="تبديل الأدوار" className="mx-auto flex max-w-6xl items-center justify-center gap-2">
      {roles.map(({ label, path, icon: Icon }) => {
        const active = pathname === path;
        return <Link key={path} to={path} aria-current={active ? "page" : undefined} className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-black transition-colors sm:flex-none sm:min-w-28 ${active ? "border-[#B8860B] bg-[#B8860B] text-white" : "border-[#d9d2c3] bg-white text-[#111111] hover:border-[#B8860B]"}`}>
          <Icon size={15} strokeWidth={2.7}/><span>{label}</span>
        </Link>;
      })}
    </nav>
    {!isHome && <Link to="/" className="mx-auto mt-2 flex w-fit items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-black text-[#775700] hover:bg-[#B8860B]/10"><Home size={14}/>رجوع للرئيسية</Link>}
  </header>;
};

export default RoleNav;
