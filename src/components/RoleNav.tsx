import { useEffect, useRef, useState } from "react";
import { Home, LayoutDashboard, Menu, UserRound, UserRoundCog, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

const roles = [
  { label: "الزبون", path: "/", icon: UserRound },
  { label: "السائق", path: "/driver", icon: UserRoundCog },
  { label: "الإدارة", path: "/admin", icon: LayoutDashboard },
];

const RoleNav = () => {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const isHome = pathname === "/";

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!panelRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => { setOpen(false); }, [pathname]);

  return <div dir="rtl" ref={panelRef} className="fixed right-3 top-[74px] z-[1000] font-sans text-[#111111]">
    <button aria-label={open ? "إغلاق القائمة" : "فتح قائمة الأدوار"} aria-expanded={open} onClick={() => setOpen((value) => !value)} className="grid h-11 w-11 place-items-center rounded-xl border-2 border-[#B8860B] bg-[#F5F2EB] text-[#111111] shadow-lg transition hover:bg-[#B8860B] hover:text-white">
      {open ? <X size={21}/> : <Menu size={22}/>}
    </button>
    {open && <div className="absolute right-0 top-[calc(100%+8px)] w-56 overflow-hidden rounded-2xl border-2 border-[#B8860B] bg-[#F5F2EB] p-2 shadow-[0_12px_35px_rgba(17,17,17,0.2)]">
      <nav aria-label="تبديل الأدوار" className="space-y-1">
        {roles.map(({ label, path, icon: Icon }) => {
          const active = pathname === path;
          return <Link key={path} to={path} aria-current={active ? "page" : undefined} onClick={() => setOpen(false)} className={`flex min-h-11 items-center gap-3 rounded-xl border px-3 text-sm font-black transition-colors ${active ? "border-[#B8860B] bg-[#B8860B] text-white" : "border-transparent text-[#111111] hover:border-[#B8860B]/40 hover:bg-white"}`}>
            <Icon size={17} strokeWidth={2.6}/><span>{label}</span>
          </Link>;
        })}
      </nav>
      {!isHome && <Link to="/" onClick={() => setOpen(false)} className="mt-2 flex min-h-10 items-center gap-2 border-t border-[#ded8ca] px-3 pt-2 text-xs font-black text-[#775700]"><Home size={15}/>رجوع للرئيسية</Link>}
    </div>}
  </div>;
};

export default RoleNav;
