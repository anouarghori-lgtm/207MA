import { useEffect, useState } from "react";
import { Copy, ShieldCheck } from "lucide-react";
import { getProfile } from "@/lib/ridesService";

const KEY = "207ma_app_v1";
const ADMIN_EMAIL = "anouarghori@gmail.com";
const DEFAULT_CODE = "123456789";
const ADMIN_CONFIG_ID = "207ma-admin-config";
type Props = { role: "rider" | "driver" | "admin"; children: (logout: () => void) => React.ReactNode };
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const write = (value: Record<string, unknown>) => localStorage.setItem(KEY, JSON.stringify(value));

export default function LocalAuthGate({ role, children }: Props) {
  const app = read();
  const [revision, setRevision] = useState(0);
  const [adminCode, setAdminCode] = useState(DEFAULT_CODE);
  const [name, setName] = useState(role === "driver" ? app.driver?.fullName || "" : app.rider?.fullName || "");
  const [phone, setPhone] = useState(role === "driver" ? app.driver?.phone || "" : app.rider?.phone || "");
  const [city, setCity] = useState(app.rider?.city || "طنجة");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [otp, setOtp] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [sent, setSent] = useState(false);
  void revision;

  useEffect(() => {
    if (role !== "admin") return;
    const load = async () => {
      try {
        const profile = await getProfile(ADMIN_CONFIG_ID);
        if (profile?.adminAccessCode) setAdminCode(String(profile.adminAccessCode));
      } catch { setAdminCode(DEFAULT_CODE); }
    };
    void load();
  }, [role]);

  const sessionKey = role === "admin" ? "adminSession" : `${role}Session`;
  const verified = Boolean(app[sessionKey]);
  const logout = () => { const latest = read(); delete latest[sessionKey]; write(latest); setRevision((n) => n + 1); };
  const register = () => {
    if (!name.trim() || !phone.trim() || (role === "rider" && !city.trim())) return;
    const latest = read();
    if (role === "driver") latest.driver = { ...latest.driver, fullName: name.trim(), phone: phone.trim() };
    else latest.rider = { ...latest.rider, fullName: name.trim(), phone: phone.trim(), city: city.trim() || "طنجة", avatar: latest.rider?.avatar || "" };
    write(latest);
    setOtp(String(Math.floor(100000 + Math.random() * 900000))); setSent(true);
  };
  const verifyOtp = () => {
    if (otpInput !== otp || otp.length !== 6) return;
    const latest = read();
    if (role === "rider") latest.rider = { ...latest.rider, fullName: name.trim(), phone: phone.trim(), city: city.trim() || "طنجة" };
    latest[sessionKey] = { verified: true, phone: phone.trim(), name: name.trim() };
    write(latest); setRevision((n) => n + 1);
  };
  const adminLogin = () => {
    if (email.trim().toLowerCase() !== ADMIN_EMAIL || code !== adminCode) return;
    const latest = read();
    latest.adminSession = { verified: true, email: ADMIN_EMAIL }; write(latest); setRevision((n) => n + 1);
  };
  if (verified) return <>{children(logout)}</>;
  return <main dir="rtl" className="grid min-h-screen place-items-center bg-[#F5F2EB] px-4 text-[#111]"><section className="w-full max-w-sm rounded-[28px] border-2 border-[#B8860B] bg-white p-6 shadow-xl"><div className="mb-5 flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#B8860B] text-white"><ShieldCheck/></span><div><div className="text-xs font-bold text-[#746b57]">207MA · طنجة</div><h1 className="text-xl font-black">{role === "admin" ? "دخول الإدارة" : role === "driver" ? "تسجيل السائق" : "تسجيل الزبون"}</h1></div></div>
  {role === "admin" ? <div className="space-y-3"><label className="block text-xs font-bold">البريد الإلكتروني<input dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-[#d9d2c3] bg-[#F5F2EB] px-3 py-3" placeholder={ADMIN_EMAIL}/></label><label className="block text-xs font-bold">كود الدخول<input dir="ltr" type="password" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} className="mt-1 w-full rounded-xl border border-[#d9d2c3] bg-[#F5F2EB] px-3 py-3"/></label><button onClick={adminLogin} className="w-full rounded-xl bg-[#B8860B] py-3 font-black text-white">دخول الإدارة</button></div> : <div className="space-y-3">{!sent ? <><label className="block text-xs font-bold">الاسم الكامل<input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-xl border border-[#d9d2c3] bg-[#F5F2EB] px-3 py-3"/></label><label className="block text-xs font-bold">رقم الهاتف<input dir="ltr" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full rounded-xl border border-[#d9d2c3] bg-[#F5F2EB] px-3 py-3"/></label>{role === "rider" && <label className="block text-xs font-bold">المدينة<input value={city} onChange={(e) => setCity(e.target.value)} className="mt-1 w-full rounded-xl border border-[#d9d2c3] bg-[#F5F2EB] px-3 py-3"/></label>}<button onClick={register} className="w-full rounded-xl bg-[#B8860B] py-3 font-black text-white">إرسال رمز واتساب</button></> : <><div className="rounded-xl bg-[#F5F2EB] p-3 text-center"><div className="text-xs font-bold">رمز التحقق المحلي (محاكاة واتساب)</div><div dir="ltr" className="my-2 text-3xl font-black tracking-[0.3em] text-[#8b6500]">{otp}</div><button onClick={() => void navigator.clipboard?.writeText(otp)} className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-2 text-xs font-bold"><Copy size={14}/>نسخ الرمز</button>{phone && <a className="mr-2 inline-block rounded-lg bg-white px-3 py-2 text-xs font-bold" href={`https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(`رمز تحقق 207MA: ${otp}`)}`} target="_blank" rel="noreferrer">فتح واتساب</a>}</div><label className="block text-xs font-bold">رمز التحقق<input dir="ltr" maxLength={6} inputMode="numeric" value={otpInput} onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))} className="mt-1 w-full rounded-xl border border-[#d9d2c3] bg-[#F5F2EB] px-3 py-3 text-center text-xl tracking-[0.3em]"/></label><button onClick={verifyOtp} className="w-full rounded-xl bg-[#B8860B] py-3 font-black text-white">تأكيد الرمز</button></>}</div>}
  <p className="mt-4 text-center text-[10px] font-bold text-[#746b57]">بوابة واتساب للتحقق · إدارة مركزية</p></section></main>;
}
export { KEY, DEFAULT_CODE };
export function currentLocationKey() { return location.pathname; }
