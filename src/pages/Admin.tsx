import { useCallback, useEffect, useMemo, useState } from "react";
import VehicleDocuments, { documentSlots, type DriverDocuments } from "@/components/VehicleDocuments";
import { BadgeCheck, ChevronDown, CircleDollarSign, ClipboardList, Eye, LayoutDashboard, Navigation, ShieldCheck, TrendingUp, UserRoundCheck, Trash2 } from "lucide-react";
import { getProfile, upsertProfile, getDriverDocuments, listDriverProfiles, listRides, deleteRide as deleteRideRecord, subscribeRidesRealtime } from "@/lib/ridesService";

type Point = { lat: number; lng: number; label: string };
type RiderProfile = { fullName: string; phone: string; city: string; avatar: string };
type Ride = { id: string; pickup: Point; dropoff: Point; distanceKm: number; fare: number; currentFare?: number; tripType: "oneway" | "roundtrip"; createdAt: string; status?: string; rider?: RiderProfile; negotiationHistory?: { id: string; speaker: string; kind: string; amount?: number; emoji?: string; at: string }[] };
type DriverData = { online?: boolean; alerts?: boolean; approval?: "review" | "approved" | "rejected"; docs?: string[]; documents?: DriverDocuments; submittedForReview?: boolean; submittedAt?: string; fullName?: string; phone?: string; suspended?: boolean; reviewConfirmedAt?: string; lockedApproved?: boolean; balance?: number; completed?: number; activeRideId?: string | null; [key: string]: unknown };
type FareConfig = { baseFare: number; perKm: number; minFare: number; roundTripMult: number };
const DEFAULT_FARES: FareConfig = { baseFare: 25, perKm: 4.5, minFare: 15, roundTripMult: 1.8 };
const ADMIN_CONFIG_ID = "207ma-admin-config";
const DEFAULT_ADMIN_CODE = "123456789";

const statusText = (status?: string) => status === "approved" ? "مقبول" : status === "rejected" ? "مرفوض" : "قيد المراجعة";
const statusStyle = (status?: string) => status === "approved" ? "bg-emerald-100 text-emerald-800" : status === "rejected" ? "bg-red-100 text-red-800" : "bg-[#B8860B]/15 text-[#775700]";
const SummaryChevron = () => <ChevronDown size={17} className="text-[#8b6500] transition-transform group-open:rotate-180"/>;

const AdminCodeCard = () => {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [message, setMessage] = useState("");
  const [code, setCode] = useState(DEFAULT_ADMIN_CODE);

  const loadCode = useCallback(async () => {
    try {
      const profile = await getProfile(ADMIN_CONFIG_ID);
      if (profile && profile.adminAccessCode) setCode(String(profile.adminAccessCode));
    } catch { setCode(DEFAULT_ADMIN_CODE); }
  }, []);

  useEffect(() => { void loadCode(); }, [loadCode]);

  const save = async () => {
    if (current !== code) { setMessage("الكود الحالي غير صحيح"); return; }
    if (next.trim().length < 6) { setMessage("الكود الجديد يجب أن يكون 6 أرقام على الأقل"); return; }
    try {
      await upsertProfile({ id: ADMIN_CONFIG_ID, role: "admin", adminAccessCode: next.trim() });
      setCode(next.trim());
      setCurrent("");
      setNext("");
      setMessage("تم حفظ الكود الجديد");
    } catch { setMessage("تعذر حفظ الكود"); }
  };

  const reset = async () => {
    try {
      await upsertProfile({ id: ADMIN_CONFIG_ID, role: "admin", adminAccessCode: DEFAULT_ADMIN_CODE });
      setCode(DEFAULT_ADMIN_CODE);
      setCurrent("");
      setNext("");
      setMessage("تمت استعادة الكود الافتراضي");
    } catch { setMessage("تعذر استعادة الكود"); }
  };

  return <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)} className="group rounded-2xl border border-[#d9d2c3] bg-white p-4 shadow-sm"><summary className="flex cursor-pointer list-none items-center justify-between font-black">تغيير كود الإدارة<ChevronDown size={17} className="text-[#8b6500]"/></summary><div className="mt-3 grid gap-2 sm:grid-cols-2"><input type="password" inputMode="numeric" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="الكود الحالي" className="rounded-xl border border-[#d9d2c3] bg-[#F5F2EB] px-3 py-2.5 text-sm"/><input type="password" inputMode="numeric" value={next} onChange={(e) => setNext(e.target.value)} placeholder="الكود الجديد" className="rounded-xl border border-[#d9d2c3] bg-[#F5F2EB] px-3 py-2.5 text-sm"/><button onClick={save} className="rounded-xl bg-[#B8860B] px-3 py-2.5 text-xs font-black text-white">حفظ الكود</button><button onClick={reset} className="rounded-xl border border-[#d9d2c3] px-3 py-2.5 text-xs font-black">استعادة الافتراضي</button></div>{message && <p className="mt-2 text-xs font-bold text-[#775700]">{message}</p>}</details>;
};

const Admin = ({ onLogout }: { onLogout: () => void }) => {
  const [toast, setToast] = useState("");
  const [saved, setSaved] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [fareForm, setFareForm] = useState<FareConfig>({ ...DEFAULT_FARES });
  const [fares, setFares] = useState<FareConfig>(DEFAULT_FARES);
  const [rides, setRides] = useState<Ride[]>([]);
  const [driver, setDriver] = useState<DriverData>({ approval: "review", docs: [], completed: 0, balance: 0, online: false, activeRideId: null });
  const [driverId, setDriverId] = useState<string | null>(null);
  const [documents, setDocuments] = useState<DriverDocuments>({});
  const [loading, setLoading] = useState(true);

  const active = rides.filter((ride) => ride.id === driver.activeRideId).length;
  const pending = rides.filter((ride) => ride.id !== driver.activeRideId && ride.status !== "completed").length;
  const completed = driver.completed ?? 0;
  const archivedCompletedRows = rides.filter((ride) => ride.status === "completed").length;
  const totalTrips = rides.length + Math.max(0, completed - archivedCompletedRows);
  const revenue = driver.balance ?? 0;
  const cards = useMemo(() => [
    { label: "مجموع الرحلات", value: String(totalTrips), icon: ClipboardList, tone: "text-[#B8860B]" },
    { label: "رحلات نشيطة / معلقة", value: String(active + pending), icon: Navigation, tone: "text-amber-700" },
    { label: "رحلات مكتملة", value: String(completed), icon: BadgeCheck, tone: "text-emerald-700" },
    { label: "مجموع المداخيل", value: `${revenue.toFixed(0)} MAD`, icon: TrendingUp, tone: "text-[#111111]" },
  ], [totalTrips, active, pending, completed, revenue]);

  const loadAdminData = useCallback(async () => {
    try {
      const [adminProfile, allRides, driverProfiles] = await Promise.all([
        getProfile(ADMIN_CONFIG_ID),
        listRides(),
        listDriverProfiles(),
      ]);
      if (adminProfile) {
        if (adminProfile.fares) {
          setFareForm({ ...DEFAULT_FARES, ...(adminProfile.fares as FareConfig) });
          setFares({ ...DEFAULT_FARES, ...(adminProfile.fares as FareConfig) });
        }
      }
      if (driverProfiles.length > 0) {
        const driverProfile = driverProfiles[0] as unknown as DriverData & { id: string };
        setDriverId(driverProfile.id);
        setDriver((current) => ({ ...current, ...driverProfile }));
        try {
          const docs = await getDriverDocuments(driverProfile.id);
          const docMap: DriverDocuments = {};
          for (const doc of docs) {
            const key = doc.doc_type as keyof DriverDocuments;
            if (key) docMap[key] = { image: doc.file_url, status: (doc.status as "review" | "approved" | "rejected") || "review" };
          }
          setDocuments(docMap);
        } catch { /* Documents not found */ }
      }
      setRides((allRides as unknown as Ride[]));
    } catch { /* Data will use defaults */ }
    setLoading(false);
  }, []);

  useEffect(() => { void loadAdminData(); }, [loadAdminData]);

  useEffect(() => {
    const unsubscribe = subscribeRidesRealtime(() => { void loadAdminData(); });
    return unsubscribe;
  }, [loadAdminData]);

  useEffect(() => { if (!toast) return; const id = window.setTimeout(() => setToast(""), 3500); return () => window.clearTimeout(id); }, [toast]);

  const fileReviewed = Boolean(driver.submittedForReview && documentSlots.every((slot) => Boolean(documents[slot.key]?.image && documents[slot.key]?.status !== "review")));

  const updateDocuments = (docs: DriverDocuments) => {
    const allApproved = documentSlots.every((slot) => docs[slot.key]?.status === "approved");
    const hasRejection = documentSlots.some((slot) => docs[slot.key]?.status === "rejected");
    setDocuments(docs);
    setDriver((current) => ({ ...current, documents: docs, approval: allApproved ? "approved" : hasRejection ? "rejected" : "review", reviewConfirmedAt: undefined, lockedApproved: false, online: false }));
  };

  const updateDriver = (changes: Partial<DriverData>) => setDriver((current) => ({ ...current, ...changes }));

  const confirmFile = async () => {
    if (!fileReviewed) return;
    const lockedApproved = documentSlots.every((slot) => documents[slot.key]?.status === "approved");
    const updated = { ...driver, reviewConfirmedAt: new Date().toISOString(), lockedApproved, approval: lockedApproved ? "approved" as const : "rejected" as const, suspended: !lockedApproved, online: false };
    setDriver(updated);
    setReviewOpen(false);
    if (!driverId) return;
    try { await upsertProfile({ id: driverId, role: "driver", ...updated }); } catch { setToast("تعذر اعتماد الملف"); }
  };

  const deleteDriverProfile = async () => {
    if (!window.confirm("واش متأكد بلي بغيتي تحذف ملف السائق نهائياً؟")) return;
    setDriver({ approval: "review", docs: [], completed: 0, balance: 0, online: false, activeRideId: null });
    if (!driverId) return;
    try { await upsertProfile({ id: driverId, role: "driver", approval: "review", docs: [], completed: 0, balance: 0, online: false, activeRideId: null }); } catch { setToast("تعذر حذف ملف السائق"); }
  };

  const removeRide = async (id: string) => {
    try { await deleteRideRecord(id); void loadAdminData(); } catch { setToast("تعذر حذف الرحلة"); }
  };

  const clearCompleted = async () => {
    try {
      const completedRides = rides.filter((ride) => ride.status === "completed");
      for (const ride of completedRides) { await deleteRideRecord(ride.id); }
      void loadAdminData();
    } catch { setToast("تعذر مسح السجل"); }
  };

  const saveFares = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await upsertProfile({ id: ADMIN_CONFIG_ID, role: "admin", fares: fareForm });
      setFares(fareForm);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2200);
    } catch { setToast("تعذر حفظ التسعيرة"); }
  };

  if (loading) return <main dir="rtl" className="min-h-screen bg-[#F5F2EB] font-sans text-[#111111] flex items-center justify-center"><div className="text-center"><div className="mx-auto mb-3 h-12 w-12 animate-spin rounded-full border-4 border-[#B8860B]/30 border-t-[#B8860B]"/><p className="text-xs font-bold text-[#746b57]">جاري تحميل البيانات...</p></div></main>;

  return <main dir="rtl" className="min-h-screen bg-[#F5F2EB] font-sans text-[#111111]">
    <header className="sticky top-0 z-30 border-b-[3px] border-[#B8860B] bg-[#F5F2EB]/95 shadow-sm backdrop-blur"><div className="mx-auto flex h-[66px] max-w-6xl items-center justify-between px-4"><div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#B8860B] text-white"><LayoutDashboard size={19}/></span><span className="text-xl font-black tracking-wider">207MA</span><span className="rounded-lg bg-[#111111] px-2 py-1 text-[10px] font-black text-white">الإدارة</span></div><div className="hidden text-xs font-bold text-[#746b57] sm:block">لوحة الإدارة · طنجة</div></div></header>
    <div className="mx-auto max-w-6xl space-y-4 px-4 pb-10 pt-5">
      <section><div className="mb-3 flex items-end justify-between"><div><p className="text-[11px] font-bold text-[#746b57]">نظرة عامة</p><h1 className="text-xl font-black">لوحة القيادة</h1></div><div className="flex items-center gap-2"><button onClick={onLogout} className="rounded-xl border border-[#B8860B] bg-white px-3 py-2 text-[10px] font-black">تسجيل الخروج</button><span className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[10px] font-black text-[#746b57]"><ShieldCheck size={14} className="text-[#B8860B]"/>إدارة مركزية</span></div></div><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{cards.map(({ label, value, icon: Icon, tone }) => <article key={label} className="rounded-2xl border border-[#d9d2c3] bg-white p-4 shadow-sm"><div className="flex items-center justify-between gap-2"><span className="text-[11px] font-bold text-[#746b57]">{label}</span><Icon className={tone} size={18}/></div><div className="mt-2 text-xl font-black">{value}</div></article>)}</div></section>
      <AdminCodeCard />
      <details className="group rounded-2xl border-2 border-[#B8860B] bg-white p-4 shadow-sm"><summary className="flex cursor-pointer list-none items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 font-black"><UserRoundCheck size={18} className="text-[#B8860B]"/>بوابة السائق والوثائق</h2><p className="mt-1 text-[10px] font-bold text-[#746b57]">{driver.fullName || "مازال ما تسجل سائق"} · {driver.online ? "متصل" : statusText(driver.approval)}</p></div><div className="flex items-center gap-2"><span className={`rounded-full px-3 py-1.5 text-[10px] font-black ${driver.suspended ? "bg-red-100 text-red-800" : statusStyle(driver.approval)}`}>{driver.suspended ? "موقوف" : driver.lockedApproved ? "مقبول وجاهز للعمل" : statusText(driver.approval)}</span><SummaryChevron/></div></summary>
        <div className="mt-4 space-y-3">{driver.fullName && <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F5F2EB] p-3 text-xs"><div><span className="block text-[10px] font-bold text-[#746b57]">الاسم الكامل</span><b>{driver.fullName}</b></div><div><span className="block text-[10px] font-bold text-[#746b57]">رقم الهاتف</span><b dir="ltr" className="inline-block">{driver.phone}</b></div></div>}
          <div className="flex items-center justify-between rounded-xl bg-[#F5F2EB] px-3 py-2 text-xs font-bold"><span>حالة الاتصال</span><span className={driver.online ? "text-emerald-700" : "text-[#746b57]"}>{driver.online ? "متصل" : "غير متصل"}</span></div>
          {driver.submittedForReview && <div className="rounded-xl border border-[#B8860B]/40 bg-[#B8860B]/10 px-3 py-2 text-xs font-black text-[#775700]">وصلات وثائق السائق للمراجعة</div>}
          {driver.reviewConfirmedAt && !reviewOpen ? <div className="space-y-3 rounded-xl bg-[#F5F2EB] p-3 text-xs font-bold"><p>تأرشف قرار مراجعة الملف.</p><div className="grid grid-cols-2 gap-2"><button disabled={!driver.lockedApproved} onClick={() => updateDriver({ online: true, suspended: false })} className="rounded-lg bg-emerald-700 px-2 py-2 font-black text-white disabled:opacity-40">الضوء الأخضر / متصل</button><button onClick={() => updateDriver({ online: false, suspended: true })} className="rounded-lg bg-red-700 px-2 py-2 font-black text-white">إيقاف</button><button onClick={() => setReviewOpen(true)} className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#B8860B] bg-white px-2 py-2 font-black text-[#775700]"><Eye size={14}/>معاينة الملف</button><button onClick={deleteDriverProfile} className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-white px-2 py-2 font-black text-red-800"><Trash2 size={14}/>حذف</button></div></div> : <>
            <VehicleDocuments documents={documents} onChange={updateDocuments} mode="admin" submittedAt={driver.submittedForReview ? driver.submittedAt : undefined}/>
            <button disabled={!fileReviewed} onClick={confirmFile} className="w-full rounded-xl border-2 border-[#9b7100] bg-[#B8860B] py-3 text-sm font-black text-white disabled:cursor-not-allowed disabled:border-[#b6aa8e] disabled:bg-[#d5cfbf] disabled:text-[#6c665a]">أوكي / اعتماد الملف</button>
            {!fileReviewed && <p className="text-center text-[10px] font-bold text-[#746b57]">راجع كل الوثائق واتخذ قراراً لكل صورة قبل اعتماد الملف.</p>}
          </>}
        </div>
      </details>
      {(driver.fullName || driver.reviewConfirmedAt) && <section className="rounded-2xl border border-[#d9d2c3] bg-white p-4 shadow-sm"><div className="mb-3 flex items-center justify-between"><h2 className="font-black">لائحة السائقين</h2><span className="rounded-full bg-[#F5F2EB] px-2.5 py-1 text-[10px] font-black">1 سائق</span></div><div className="space-y-3 rounded-xl bg-[#F5F2EB] p-3"><div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><div className="font-black">{driver.fullName || "اسم غير مسجل"}</div><div dir="ltr" className="mt-1 text-right text-xs font-bold text-[#746b57]">{driver.phone || "—"}</div></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-black ${driver.suspended ? "bg-red-100 text-red-800" : statusStyle(driver.approval)}`}>{driver.suspended ? "موقوف" : driver.lockedApproved ? "مقبول" : statusText(driver.approval)}</span></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><button disabled={!driver.lockedApproved} onClick={() => updateDriver({ online: true, suspended: false })} className="rounded-lg border border-emerald-700 bg-emerald-700 px-2 py-2 text-[10px] font-black text-white disabled:cursor-not-allowed disabled:opacity-40">الضوء الأخضر / متصل</button><button onClick={() => updateDriver({ online: false, suspended: true })} className="rounded-lg border border-red-700 bg-red-700 px-2 py-2 text-[10px] font-black text-white">إيقاف</button><button onClick={() => setReviewOpen(true)} className="flex items-center justify-center gap-1 rounded-lg border border-[#B8860B] bg-white px-2 py-2 text-[10px] font-black"><Eye size={13}/>معاينة الملف</button><button onClick={deleteDriverProfile} className="flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-white px-2 py-2 text-[10px] font-black text-red-800"><Trash2 size={13}/>حذف</button></div></div></section>}
      <details className="group rounded-2xl border border-[#d9d2c3] bg-white p-4 shadow-sm"><summary className="flex cursor-pointer list-none items-center justify-between"><span className="flex items-center gap-2 font-black"><CircleDollarSign size={18} className="text-[#B8860B]"/>إعدادات التسعيرة</span><span className="flex items-center gap-2"><span className="text-[10px] font-bold text-[#746b57]">{fares.baseFare} MAD · {fares.perKm} / كم</span><SummaryChevron/></span></summary><div className="mt-4"><form onSubmit={saveFares} className="grid grid-cols-1 gap-3 sm:grid-cols-3">{([{ key: "baseFare", label: "السعر الأساسي", step: "1" }, { key: "perKm", label: "السعر لكل كيلومتر", step: "0.1" }, { key: "minFare", label: "أقل تسعيرة", step: "1" }] as const).map((field) => <label key={field.key} className="space-y-1 text-[11px] font-bold text-[#746b57]">{field.label} (MAD)<input type="number" min="0" step={field.step} value={fareForm[field.key]} onChange={(event) => setFareForm((current) => ({ ...current, [field.key]: Number(event.target.value) }))} className="w-full rounded-xl border border-[#d9d2c3] bg-[#F5F2EB] px-3 py-2.5 text-sm font-black text-[#111111] outline-none focus:border-[#B8860B]"/></label>)}<button className="rounded-xl border-2 border-[#9b7100] bg-[#B8860B] px-4 py-2.5 text-sm font-black text-white sm:col-span-3">{saved ? "تسجلات الإعدادات ✓" : "حفظ التسعيرة"}</button></form><div className="mt-3 rounded-xl bg-[#F5F2EB] px-3 py-2 text-[10px] font-bold text-[#746b57]">مضاعف الذهاب والإياب الحالي: {fares.roundTripMult}×</div></div></details>
      <details className="group overflow-hidden rounded-2xl border border-[#d9d2c3] bg-white shadow-sm"><summary className="flex cursor-pointer list-none items-center justify-between p-4"><span><span className="block font-black">تدبير الرحلات</span><span className="mt-1 block text-[10px] font-bold text-[#746b57]">{rides.length} سجل</span></span><span className="flex items-center gap-2 rounded-full bg-[#F5F2EB] px-2.5 py-1 text-[10px] font-black">{rides.length}<SummaryChevron/></span></summary><div className="flex justify-end border-t border-[#e7e1d5] p-3"><button onClick={clearCompleted} className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-black text-red-800">مسح السجل المكتمل</button></div><div className="overflow-x-auto"><table className="w-full min-w-[980px] text-right text-xs"><thead className="bg-[#F5F2EB] text-[10px] font-black text-[#746b57]"><tr><th className="px-3 py-3">الزبون</th><th className="px-3 py-3">الانطلاق</th><th className="px-3 py-3">الوجهة</th><th className="px-3 py-3">نوع الرحلة</th><th className="px-3 py-3">المسافة</th><th className="px-3 py-3">الثمن</th><th className="px-3 py-3">الحالة</th><th className="px-3 py-3">إجراء</th></tr></thead><tbody className="divide-y divide-[#eee9df]">{rides.map((ride) => { const isActive = ride.id === driver.activeRideId; return <tr key={ride.id}><td className="px-3 py-3"><div className="flex min-w-[150px] items-center gap-2"><div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full border border-[#B8860B] bg-[#F5F2EB]">{ride.rider?.avatar ? <img src={ride.rider.avatar} alt="صورة الزبون" className="h-full w-full object-cover"/> : <span className="text-[10px] font-black">207</span>}</div><div className="min-w-0"><div className="truncate font-black">{ride.rider?.fullName || "زبون"}</div><div dir="ltr" className="text-right text-[9px] font-bold text-[#746b57]">{ride.rider?.phone || "—"}</div><div className="text-[9px] font-bold text-[#746b57]">{ride.rider?.city || "طنجة"}</div></div></div></td><td className="max-w-[150px] truncate px-3 py-3 font-bold">{ride.pickup.label}</td><td className="max-w-[150px] truncate px-3 py-3 font-bold">{ride.dropoff.label}</td><td className="px-3 py-3 font-bold">{ride.tripType === "roundtrip" ? "ذهاب وإياب" : "ذهاب فقط"}</td><td className="px-3 py-3 font-bold">{ride.distanceKm} كم</td><td className="px-3 py-3 font-black">{ride.currentFare ?? ride.fare} MAD</td><td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-black ${ride.status === "completed" ? "bg-slate-200 text-slate-800" : isActive || ride.status === "accepted" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>{ride.status === "completed" ? "مكتملة" : isActive || ride.status === "accepted" ? "نشطة" : ride.status === "negotiating" ? "تفاوض" : "معلقة"}</span></td><td className="px-3 py-3"><button onClick={() => removeRide(ride.id)} className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 font-black text-red-800">حذف</button></td></tr>; })}</tbody></table>{rides.length === 0 && <p className="px-4 py-8 text-center text-xs font-bold text-[#746b57]">ما كايناش رحلات محفوظة</p>}</div></details>
    </div>
    {toast && <div role="status" className="fixed bottom-4 left-1/2 z-[700] w-[calc(100%-32px)] max-w-sm -translate-x-1/2 rounded-2xl bg-[#111111] px-4 py-3 text-center text-sm font-bold text-white shadow-xl">{toast}</div>}
  </main>;
};

export default Admin;
