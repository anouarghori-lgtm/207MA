import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, Marker, Polyline, TileLayer } from "react-leaflet";
import L from "leaflet";
import { ArrowRight, Bell, BellOff, Check, CheckCheck, ChevronDown, CircleDollarSign, MapPin, Navigation, Power, Trash2 } from "lucide-react";
import VehicleDocuments, { documentSlots, type DriverDocuments } from "@/components/VehicleDocuments";
import "leaflet/dist/leaflet.css";

type Point = { lat: number; lng: number; label: string };
type Ride = { id: string; pickup: Point; dropoff: Point; distanceKm: number; fare: number; tripType: "oneway" | "roundtrip"; createdAt: string };
type AppData = { fares?: { baseFare: number; perKm: number; minFare: number; roundTripMult: number }; rides?: Ride[]; driver?: DriverData };
type DriverData = { online: boolean; alerts: boolean; approval: "review" | "approved" | "rejected"; docs: string[]; documents?: DriverDocuments; submittedForReview?: boolean; submittedAt?: string; fullName?: string; phone?: string; suspended?: boolean; reviewConfirmedAt?: string; lockedApproved?: boolean; balance: number; completed: number; activeRideId: string | null; stage: "pickup" | "dropoff" | "done"; offer: number; driverConfirmed: boolean; riderConfirmed: boolean };
const KEY = "207ma_app_v1";
const center: [number, number] = [35.7595, -5.834];
const defaultDriver: DriverData = { online: false, alerts: true, approval: "review", docs: [], documents: {}, submittedForReview: false, submittedAt: undefined, fullName: "", phone: "", suspended: false, balance: 0, completed: 0, activeRideId: null, stage: "pickup", offer: 0, driverConfirmed: false, riderConfirmed: false };
const pin = (color: string, label: string) => L.divIcon({ className: "", html: `<div style="width:34px;height:34px;border:3px solid #F5F2EB;border-radius:50% 50% 50% 8px;background:${color};color:white;display:grid;place-items:center;font:bold 12px Arial;transform:rotate(-45deg);box-shadow:0 3px 10px #1115"><span style="transform:rotate(45deg)">${label}</span></div>`, iconSize: [34, 42], iconAnchor: [17, 40] });
const pickupPin = pin("#B8860B", "P");
const dropPin = pin("#111111", "D");

const Driver = () => {
  const [data, setData] = useState<AppData>(() => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } });
  const driver = { ...defaultDriver, ...data.driver };
  const [toast, setToast] = useState("");
  const [offerText, setOfferText] = useState("");
  const audioRef = useRef<AudioContext | null>(null);
  const notifiedRide = useRef<string | null>(null);
  const rides = data.rides ?? [];
  const documentsApproved = documentSlots.every((slot) => driver.documents?.[slot.key]?.status === "approved");
  const profileComplete = Boolean(driver.fullName?.trim() && driver.phone?.trim());
  const readyForDispatch = Boolean(driver.lockedApproved && driver.approval === "approved" && documentsApproved && profileComplete && !driver.suspended);
  const activeRide = rides.find((ride) => ride.id === driver.activeRideId) ?? null;
  const incomingRide = driver.online && readyForDispatch ? rides.find((ride) => ride.id !== driver.activeRideId) ?? null : null;

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify({ ...data, driver })); }, [data, driver]);
  useEffect(() => { if (!toast) return; const id = window.setTimeout(() => setToast(""), 3500); return () => window.clearTimeout(id); }, [toast]);
  useEffect(() => {
    if (!incomingRide || !driver.alerts || notifiedRide.current === incomingRide.id) return;
    notifiedRide.current = incomingRide.id;
    try {
      const audio = audioRef.current ?? new AudioContext();
      audioRef.current = audio;
      if (audio.state === "suspended") void audio.resume();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = "sine"; oscillator.frequency.value = 880; gain.gain.value = 0.08;
      oscillator.connect(gain); gain.connect(audio.destination); oscillator.start();
      window.setTimeout(() => { oscillator.stop(); }, 220);
    } catch { /* Audio may be unavailable until the user interacts with the page. */ }
  }, [incomingRide, driver.alerts]);
  const updateDriver = (changes: Partial<DriverData>) => setData((current) => ({ ...current, driver: { ...defaultDriver, ...current.driver, ...changes } }));
  useEffect(() => {
    if (driver.online && !readyForDispatch) updateDriver({ online: false });
  }, [driver.online, readyForDispatch]);
  const toggleOnline = () => {
    if (!driver.online && !readyForDispatch) { setToast("خاص موافقة الإدارة النهائية على الملف قبل الاتصال"); return; }
    updateDriver({ online: !driver.online });
  };
  const updateProfile = (changes: { fullName?: string; phone?: string }) => updateDriver({ ...changes, approval: "review", online: false, submittedForReview: false, submittedAt: undefined, reviewConfirmedAt: undefined, lockedApproved: false });
  const updateDocuments = (documents: DriverDocuments) => updateDriver({ documents, approval: "review", online: false, submittedForReview: false, submittedAt: undefined, reviewConfirmedAt: undefined, lockedApproved: false });
  const submitDocuments = () => {
    if (!profileComplete || !documentSlots.every((slot) => Boolean(driver.documents?.[slot.key]?.image))) return;
    const submittedAt = new Date().toISOString();
    updateDriver({ submittedForReview: true, submittedAt, approval: "review", online: false });
    setToast("تم إرسال جميع الوثائق للإدارة — في انتظار الموافقة ✅");
    try {
      const audio = new AudioContext();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.frequency.value = 660;
      gain.gain.value = 0.06;
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start();
      window.setTimeout(() => { oscillator.stop(); void audio.close(); }, 180);
    } catch { /* Audio may be unavailable on this device. */ }
  };
  const journeyPoints = useMemo(() => activeRide ? (driver.stage === "pickup" ? [center, [activeRide.pickup.lat, activeRide.pickup.lng] as [number, number]] : [[activeRide.pickup.lat, activeRide.pickup.lng] as [number, number], [activeRide.dropoff.lat, activeRide.dropoff.lng] as [number, number]]) : [], [activeRide, driver.stage]);
  const startIncomingRide = () => { if (!incomingRide) return; updateDriver({ activeRideId: incomingRide.id, stage: "pickup", offer: incomingRide.fare, driverConfirmed: false, riderConfirmed: false }); setToast("تقبلات الرحلة — الطريق لنقطة الانطلاق"); };
  const continueRide = () => { if (driver.stage === "pickup") { updateDriver({ stage: "dropoff" }); setToast("وصلتي للزبون. تبدّل المسار للوجهة"); } else { if (!activeRide) return; updateDriver({ stage: "done", activeRideId: null, completed: driver.completed + 1, balance: driver.balance + (driver.offer || activeRide.fare) }); setData((current) => ({ ...current, rides: (current.rides ?? []).filter((ride) => ride.id !== activeRide.id) })); setToast("سالِت الرحلة وتزاد الرصيد ديالك"); } };
  const adminStatus = driver.approval === "approved" ? "مقبول" : driver.approval === "rejected" ? "مرفوض" : "قيد المراجعة";
  const confirmOffer = () => { if (!activeRide || !offerText) return; const offer = Math.max(1, Number(offerText)); const driverConfirmed = true; const riderConfirmed = Math.abs(offer - activeRide.fare) <= 2; updateDriver({ offer, driverConfirmed, riderConfirmed }); setOfferText(""); setToast(riderConfirmed ? "توافق الثمن من الطرفين 🤝" : "تسيفط العرض للزبون 😅"); };

  return <main dir="rtl" className="min-h-screen bg-[#F5F2EB] font-sans text-[#111111]">
    <header className="sticky top-0 z-[500] flex h-[66px] items-center justify-between border-b-[3px] border-[#B8860B] bg-[#F5F2EB]/95 px-4 shadow-sm backdrop-blur">
      <div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#B8860B] text-white"><Navigation size={19}/></span><span className="text-xl font-black tracking-wider">207MA</span><span className="rounded-lg bg-[#111111] px-2 py-1 text-[10px] font-black text-white">السائق</span></div>
      <button onClick={toggleOnline} className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-xs font-black ${driver.online ? "border-emerald-700 bg-emerald-700 text-white" : "border-[#B8860B] bg-white text-[#111]"}`}><Power size={15}/>{driver.online ? "متصل" : "غير متصل"}</button>
    </header>
    <div className="mx-auto max-w-2xl space-y-4 px-4 pb-10 pt-4">
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border-2 border-[#B8860B] bg-white p-4 shadow-sm"><div className="flex items-center gap-2 text-xs font-bold text-[#746b57]"><CircleDollarSign size={17} className="text-[#B8860B]"/>الرصيد</div><div className="mt-1 text-2xl font-black">{driver.balance.toFixed(0)} <span className="text-xs">MAD</span></div></div>
        <div className="rounded-2xl border border-[#d9d2c3] bg-white p-4 shadow-sm"><div className="flex items-center gap-2 text-xs font-bold text-[#746b57]"><CheckCheck size={17} className="text-[#B8860B]"/>رحلات مكملة</div><div className="mt-1 text-2xl font-black">{driver.completed}</div></div>
      </section>
      <details className="group rounded-2xl border border-[#d9d2c3] bg-white p-4 shadow-sm"><summary className="flex cursor-pointer list-none items-center justify-between gap-3"><div><h1 className="font-black">الوثائق والتحقق</h1><p className="mt-1 text-[10px] font-bold text-[#746b57]">{driver.fullName || "بيانات السائق"} · {driver.phone || "أضف رقم الهاتف"}</p></div><div className="flex items-center gap-2"><span className={`rounded-full px-3 py-1.5 text-[10px] font-black ${readyForDispatch ? "bg-emerald-100 text-emerald-800" : driver.approval === "rejected" ? "bg-red-100 text-red-800" : "bg-[#B8860B]/15 text-[#775700]"}`}>{readyForDispatch ? "مقبول وجاهز للعمل" : adminStatus}</span><span className="grid h-8 w-8 place-items-center rounded-full bg-[#F5F2EB] text-[#8b6500]"><ChevronDown size={17} className="transition-transform group-open:rotate-180"/></span></div></summary>
        <div className="mt-4">
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-[11px] font-bold text-[#746b57]">الاسم الكامل<input required value={driver.fullName ?? ""} onChange={(event) => updateProfile({ fullName: event.target.value })} placeholder="الاسم الكامل" className="w-full rounded-xl border border-[#d9d2c3] bg-[#F5F2EB] px-3 py-2.5 text-sm font-black text-[#111111] outline-none focus:border-[#B8860B]"/></label>
          <label className="space-y-1 text-[11px] font-bold text-[#746b57]">رقم الهاتف<input required type="tel" inputMode="tel" value={driver.phone ?? ""} onChange={(event) => updateProfile({ phone: event.target.value })} placeholder="06XXXXXXXX" className="w-full rounded-xl border border-[#d9d2c3] bg-[#F5F2EB] px-3 py-2.5 text-sm font-black text-[#111111] outline-none focus:border-[#B8860B]"/></label>
        </div>
        <VehicleDocuments documents={driver.documents ?? {}} onChange={updateDocuments} mode="driver" submittedAt={driver.submittedForReview ? driver.submittedAt : undefined} onSubmit={submitDocuments} canSubmit={profileComplete} />
        {!documentsApproved && !driver.submittedForReview && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900">كمّل الوثائق التسعة، ومن بعد صيفطهم للإدارة باش تراجعهم.</p>}
        </div>
      </details>
      <section className="flex items-center justify-between rounded-2xl border border-[#d9d2c3] bg-white px-4 py-3 shadow-sm"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#B8860B]/10 text-[#926900]">{driver.alerts ? <Bell size={17}/> : <BellOff size={17}/>}</span><div><div className="text-sm font-black">تنبيه الرحلات الجديدة</div><div className="text-[10px] font-bold text-[#746b57]">صوت قصير عند وصول طلب</div></div></div><button aria-label="تبديل التنبيه الصوتي" onClick={() => updateDriver({ alerts: !driver.alerts })} className={`relative h-7 w-12 rounded-full transition ${driver.alerts ? "bg-[#B8860B]" : "bg-[#c8c2b6]"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${driver.alerts ? "left-1" : "left-6"}`}/></button></section>
      {driver.online && driver.approval !== "approved" && <div className="rounded-xl border border-amber-600/40 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">الحساب خاصو الموافقة باش يبان ليك طلبات الرحلات.</div>}
      {incomingRide && !activeRide && <section className="rounded-2xl border-2 border-[#B8860B] bg-white p-4 shadow-md"><div className="mb-3 flex items-center justify-between"><h2 className="font-black">طلب رحلة جديد 🚕</h2><span className="rounded-full bg-[#B8860B]/15 px-2 py-1 text-xs font-black">{incomingRide.fare} MAD</span></div><p className="text-xs font-bold">{incomingRide.pickup.label} <ArrowRight className="mx-1 inline" size={13}/> {incomingRide.dropoff.label}</p><button onClick={startIncomingRide} className="mt-3 w-full rounded-xl bg-[#B8860B] py-3 text-sm font-black text-white">قبول الرحلة</button></section>}
      {activeRide && <section className="overflow-hidden rounded-2xl border-2 border-[#B8860B] bg-white shadow-md"><div className="flex items-center justify-between px-4 py-3"><div><div className="text-[10px] font-bold text-[#746b57]">المسار الحالي</div><h2 className="font-black">{driver.stage === "pickup" ? "توجّه لنقطة الانطلاق" : "الرحلة نحو الوجهة"}</h2></div><span className="rounded-lg bg-[#F5F2EB] px-2 py-1 text-xs font-black">{driver.stage === "pickup" ? "1 / 2" : "2 / 2"}</span></div><div className="h-[230px]"><MapContainer center={center} zoom={13} zoomControl={false} className="h-full w-full"><TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/><Marker position={[activeRide.pickup.lat, activeRide.pickup.lng]} icon={pickupPin}/><Marker position={[activeRide.dropoff.lat, activeRide.dropoff.lng]} icon={dropPin}/><Polyline positions={journeyPoints} pathOptions={{ color: "#B8860B", weight: 5 }}/></MapContainer></div><div className="space-y-2 p-4"><p className="text-xs font-bold"><MapPin size={14} className="ml-1 inline text-[#B8860B]"/>{driver.stage === "pickup" ? activeRide.pickup.label : activeRide.dropoff.label}</p><button onClick={continueRide} className="w-full rounded-xl bg-[#B8860B] py-3 text-sm font-black text-white">{driver.stage === "pickup" ? "وصلت للزبون" : "إنهاء الرحلة"}</button></div></section>}
      {activeRide && <section className="rounded-2xl border border-[#d9d2c3] bg-white p-4 shadow-sm"><div className="mb-3 flex items-center justify-between"><h2 className="font-black">تفاهمو على الثمن</h2><span className="text-sm font-black text-[#8b6500]">{activeRide.fare} MAD</span></div><div className="mb-3 flex flex-wrap gap-2">{["😅", "🤝", "😂", "💸", "😬", "😉"].map((emoji) => <button key={emoji} onClick={() => setToast(`${emoji} تسيفطات للزبون`)} className="grid h-10 w-10 place-items-center rounded-xl border border-[#ded8ca] bg-[#F5F2EB] text-xl">{emoji}</button>)}</div><div className="flex gap-2"><input inputMode="numeric" value={offerText} onChange={(event) => setOfferText(event.target.value)} placeholder="عرضك بالدرهم" className="min-w-0 flex-1 rounded-xl border border-[#d9d2c3] bg-[#F5F2EB] px-3 text-sm font-bold outline-none focus:border-[#B8860B]"/><button onClick={confirmOffer} className="rounded-xl bg-[#111111] px-4 text-xs font-black text-white">إرسال العرض</button></div><div className="mt-3 flex items-center justify-between rounded-xl bg-[#F5F2EB] px-3 py-2 text-xs font-bold"><span>{driver.driverConfirmed ? "✅ عرض السائق" : "⏳ تأكيد السائق"}</span><span>{driver.riderConfirmed ? "✅ موافقة الزبون" : "⏳ موافقة الزبون"}</span></div></section>}
      <details className="group rounded-2xl border border-[#d9d2c3] bg-white p-4 shadow-sm"><summary className="flex cursor-pointer list-none items-center justify-between"><span className="font-black">الطلبات المحفوظة</span><span className="flex items-center gap-2"><span className="rounded-full bg-[#B8860B]/15 px-2.5 py-1 text-[10px] font-black">{rides.length}</span><ChevronDown size={17} className="text-[#8b6500] transition-transform group-open:rotate-180"/></span></summary><p className="mt-1 text-[10px] font-bold text-[#746b57]">محفوظة محلياً فهاد الجهاز</p><div className="mt-3">{rides.length === 0 ? <p className="rounded-xl bg-[#F5F2EB] px-3 py-3 text-center text-xs font-bold text-[#746b57]">ما كايناش طلبات محفوظة دابا</p> : <div className="space-y-2">{rides.map((ride) => <div key={ride.id} className="flex items-center gap-3 rounded-xl bg-[#F5F2EB] p-3"><div className="min-w-0 flex-1"><div className="truncate text-xs font-black">{ride.pickup.label} ← {ride.dropoff.label}</div><div className="mt-1 text-[10px] font-bold text-[#746b57]">{ride.distanceKm} كم · {ride.fare} MAD</div></div><button aria-label="حذف الرحلة المحفوظة" onClick={() => { setData((current) => ({ ...current, rides: (current.rides ?? []).filter((item) => item.id !== ride.id) })); if (driver.activeRideId === ride.id) updateDriver({ activeRideId: null }); setToast("تحيدات الرحلة من السجل"); }} className="grid h-9 w-9 place-items-center rounded-lg border border-red-200 bg-white text-red-700"><Trash2 size={16}/></button></div>)}</div>}</div></details>
      {driver.driverConfirmed && <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#746b57]"><Check size={14} className="text-emerald-700"/>التفاوض كيتسجل محلياً</div>}
    </div>
    {toast && <div role="status" className="fixed bottom-4 left-1/2 z-[700] w-[calc(100%-32px)] max-w-sm -translate-x-1/2 rounded-2xl bg-[#111111] px-4 py-3 text-center text-sm font-bold text-white shadow-xl">{toast}</div>}
  </main>;
};

export default Driver;
