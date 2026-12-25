import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, Marker, TileLayer, useMapEvents, Polyline } from "react-leaflet";
import L from "leaflet";
import { ArrowDown, ArrowUp, Check, LocateFixed, MapPin, Navigation, ShieldCheck, UserRound, X } from "lucide-react";
import { getProfile, upsertProfile, listRides, createRide, updateRide, subscribeRidesRealtime } from "@/lib/ridesService";
const ADMIN_CONFIG_ID = "207ma-admin-config";
import "leaflet/dist/leaflet.css";

type Point = { lat: number; lng: number; label: string };
type FareConfig = { baseFare: number; perKm: number; minFare: number; roundTripMult: number };
type RiderProfile = { fullName: string; phone: string; city: string; avatar: string };
type Negotiation = { id: string; speaker: "rider" | "driver"; kind: "offer" | "accept" | "emoji"; amount?: number; emoji?: string; at: string };
type Ride = { id: string; pickup: Point; dropoff: Point; distanceKm: number; fare: number; currentFare: number; agreedFare?: number; tripType: "oneway" | "roundtrip"; createdAt: string; status: "pending" | "negotiating" | "accepted" | "completed"; rider: RiderProfile; negotiationHistory: Negotiation[]; riderConfirmed?: boolean; driverConfirmed?: boolean };
const DEFAULT_FARES: FareConfig = { baseFare: 25, perKm: 4.5, minFare: 15, roundTripMult: 1.8 };
const DEFAULT_RIDER: RiderProfile = { fullName: "", phone: "", city: "طنجة", avatar: "" };
const TANGIER: [number, number] = [35.7595, -5.834];
const initialPickup: Point = { lat: 35.7595, lng: -5.834, label: "طنجة، وسط المدينة" };
const initialDropoff: Point = { lat: 35.776, lng: -5.812, label: "طنجة، المحطة" };
const EMOJIS = ["😅", "🤝", "😂", "💸", "😬", "😉"];
const USER_ID_KEY = "207ma_user_id";

function getUserId(): string {
  let id = localStorage.getItem(USER_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(USER_ID_KEY, id);
  }
  return id;
}

function makePin(color: string, glyph: string) { return L.divIcon({ className: "", html: `<div class="map-pin" style="--pin:${color}"><span>${glyph}</span></div>`, iconSize: [38, 46], iconAnchor: [19, 43] }); }
function riderMapIcon(avatar: string, name: string) { const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").replace(/[&<>"']/g, ""); const photo = avatar.startsWith("data:image/") ? `<img src="${avatar}" style="width:100%;height:100%;object-fit:cover;border-radius:9999px"/>` : `<span style="font:bold 13px Arial;color:#111">${initials || "207"}</span>`; return L.divIcon({ className: "", html: `<div style="width:42px;height:42px;border:3px solid #B8860B;border-radius:9999px;background:#F5F2EB;display:grid;place-items:center;overflow:hidden;box-shadow:0 3px 12px #1115">${photo}</div>`, iconSize: [42, 42], iconAnchor: [21, 21] }); }
const pickupIcon = makePin("#B8860B", "P");
const dropoffIcon = makePin("#111111", "D");
function MapTapHandler({ onMapTap }: { onMapTap: (lat: number, lng: number) => void }) { useMapEvents({ click: (event) => onMapTap(event.latlng.lat, event.latlng.lng) }); return null; }
function distanceBetween(a: Point, b: Point) { const rad = (n: number) => (n * Math.PI) / 180; const dLat = rad(b.lat - a.lat); const dLng = rad(b.lng - a.lng); const value = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2; return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value)); }
function imageData(file: File) { return new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onerror = () => reject(new Error("تعذر تحميل الصورة")); reader.onload = () => { const img = new Image(); img.onerror = () => reject(new Error("الصورة غير صالحة")); img.onload = () => { const canvas = document.createElement("canvas"); const scale = Math.min(1, 320 / Math.max(img.width, img.height)); canvas.width = img.width * scale; canvas.height = img.height * scale; canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height); resolve(canvas.toDataURL("image/jpeg", 0.76)); }; img.src = String(reader.result); }; reader.readAsDataURL(file); }); }

const Index = ({ onLogout }: { onLogout: () => void }) => {
  const userId = useMemo(() => getUserId(), []);
  const [pickup, setPickup] = useState<Point>(initialPickup);
  const [dropoff, setDropoff] = useState<Point>(initialDropoff);
  const [tripType, setTripType] = useState<"oneway" | "roundtrip">("oneway");
  const [activePoint, setActivePoint] = useState<"pickup" | "dropoff">("pickup");
  const [notice, setNotice] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [offerText, setOfferText] = useState("");
  const [rider, setRider] = useState<RiderProfile>(DEFAULT_RIDER);
  const [fares, setFares] = useState<FareConfig>(DEFAULT_FARES);
  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const riderIcon = useMemo(() => riderMapIcon(rider.avatar, rider.fullName), [rider.avatar, rider.fullName]);
  const distanceKm = useMemo(() => distanceBetween(pickup, dropoff), [pickup, dropoff]);
  const fare = useMemo(() => { const base = Math.max(fares.minFare, fares.baseFare + distanceKm * fares.perKm); return Math.round(base * (tripType === "roundtrip" ? fares.roundTripMult : 1)); }, [distanceKm, fares, tripType]);
  const currentRide = rides.find((ride) => ride.rider?.phone === rider.phone && ride.status !== "completed") ?? null;
  const profileSaveTimer = useRef<number | null>(null);

  const refreshRides = useCallback(async () => {
    try {
      const data = await listRides();
      setRides((data as unknown as Ride[]).filter((ride) => ride.rider?.phone === rider.phone));
    } catch { setRides([]); }
  }, [rider.phone]);

  useEffect(() => {
    const load = async () => {
      try {
        const [profile, adminConfig] = await Promise.all([
          getProfile(userId),
          getProfile(ADMIN_CONFIG_ID),
        ]);
        if (profile) {
          setRider({ ...DEFAULT_RIDER, ...(profile as unknown as Partial<RiderProfile>) });
        }
        if (adminConfig?.fares) {
          setFares({ ...DEFAULT_FARES, ...(adminConfig.fares as FareConfig) });
        }
      } catch { /* Profile not found yet */ }
      setLoading(false);
    };
    void load();
  }, [userId]);

  useEffect(() => {
    if (!loading) void refreshRides();
  }, [loading, refreshRides]);

  useEffect(() => {
    const unsubscribe = subscribeRidesRealtime(() => { void refreshRides(); });
    return unsubscribe;
  }, [refreshRides]);

  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 3200); return () => window.clearTimeout(timer); }, [notice]);

  useEffect(() => {
    if (profileSaveTimer.current) window.clearTimeout(profileSaveTimer.current);
    profileSaveTimer.current = window.setTimeout(() => {
      if (rider.fullName.trim() || rider.phone.trim()) {
        void upsertProfile({ id: userId, role: "rider", ...rider }).catch(() => undefined);
      }
    }, 600);
    return () => { if (profileSaveTimer.current) window.clearTimeout(profileSaveTimer.current); };
  }, [rider, userId]);

  const updateRider = (changes: Partial<RiderProfile>) => setRider((current) => ({ ...DEFAULT_RIDER, ...current, ...changes }));

  const setMapPoint = async (lat: number, lng: number) => {
    const target = activePoint;
    const coordinates = `${lat.toFixed(4)}، ${lng.toFixed(4)}`;
    const point = { lat, lng, label: coordinates };
    if (target === "pickup") setPickup(point); else setDropoff(point);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&accept-language=ar,fr`);
      if (!response.ok) throw new Error("Place lookup unavailable");
      const result = await response.json() as { name?: string; display_name?: string; address?: Record<string, string> };
      const address = result.address || {};
      const placeName = result.name || address.neighbourhood || address.suburb || address.quarter || address.road || address.city_district || address.city || result.display_name?.split(",").slice(0, 2).join("، ");
      if (!placeName) return;
      const resolved = { ...point, label: `${placeName}${placeName.includes("طنجة") || placeName.includes("Tangier") ? "" : "، طنجة"}` };
      if (target === "pickup") setPickup((current) => current.lat === lat && current.lng === lng ? resolved : current);
      else setDropoff((current) => current.lat === lat && current.lng === lng ? resolved : current);
    } catch { /* Keep coordinate label */ }
  };

  const requestRide = async () => {
    if (!rider.fullName.trim() || !rider.phone.trim()) { setProfileOpen(true); setNotice("كمّل الاسم الكامل ورقم الهاتف قبل طلب السيارة"); return; }
    const ride: Partial<Ride> = { pickup, dropoff, distanceKm: Number(distanceKm.toFixed(1)), fare, currentFare: fare, tripType, status: "pending", rider: { ...rider }, negotiationHistory: [] };
    try {
      await createRide(ride as Record<string, unknown>);
      setNotice("تسجّل طلبك — غادي يبان للسائق دابا");
      void refreshRides();
    } catch { setNotice("تعذر إرسال الطلب — عاود المحاولة"); }
  };

  const riderOffer = async () => {
    const amount = Number(offerText);
    if (!currentRide || !Number.isFinite(amount) || amount < 1) return;
    const entry: Negotiation = { id: crypto.randomUUID(), speaker: "rider", kind: "offer", amount, at: new Date().toISOString() };
    try {
      await updateRide(currentRide.id, { status: "negotiating", currentFare: amount, riderConfirmed: false, driverConfirmed: false, agreedFare: null, negotiationHistory: [...(currentRide.negotiationHistory ?? []), entry] });
      setOfferText("");
      void refreshRides();
    } catch { setNotice("تعذر إرسال العرض"); }
  };

  const acceptFare = async () => {
    if (!currentRide) return;
    const entry: Negotiation = { id: crypto.randomUUID(), speaker: "rider", kind: "accept", amount: currentRide.currentFare, at: new Date().toISOString() };
    try {
      await updateRide(currentRide.id, { riderConfirmed: true, agreedFare: currentRide.driverConfirmed ? currentRide.currentFare : currentRide.agreedFare, status: currentRide.driverConfirmed ? "accepted" : currentRide.status, negotiationHistory: [...(currentRide.negotiationHistory ?? []), entry] });
      setNotice(currentRide.driverConfirmed ? "تأكد الثمن من الطرفين 🤝" : "تأكد الثمن ديالك — كنتسناو موافقة السائق");
      void refreshRides();
    } catch { setNotice("تعذر تأكيد الثمن"); }
  };

  const sendEmoji = async (emoji: string) => {
    if (!currentRide) return;
    const entry: Negotiation = { id: crypto.randomUUID(), speaker: "rider", kind: "emoji", emoji, at: new Date().toISOString() };
    try {
      await updateRide(currentRide.id, { negotiationHistory: [...(currentRide.negotiationHistory ?? []), entry] });
      void refreshRides();
    } catch { /* Silent */ }
  };

  return <main dir="rtl" className="min-h-screen bg-[#F5F2EB] text-[#111111] font-sans">
    <header className="absolute inset-x-0 top-0 z-[500] flex h-[66px] items-center justify-between border-b-[3px] border-[#B8860B] bg-[#F5F2EB]/95 px-5 shadow-sm backdrop-blur-sm"><div className="flex items-center gap-2"><div className="grid h-9 w-9 place-items-center rounded-xl bg-[#B8860B] text-white"><Navigation size={20} strokeWidth={2.8}/></div><span className="text-[22px] font-black tracking-[0.08em]">207MA</span></div><div className="flex items-center gap-1.5 rounded-full border border-[#B8860B]/40 bg-white/70 px-3 py-1.5 text-xs font-bold"><span className="h-2 w-2 rounded-full bg-emerald-500"/>طنجة</div></header>
    <section className="relative h-[100dvh] min-h-[720px] overflow-hidden border-x-4 border-[#B8860B]"><div className="absolute inset-0 pt-[66px] pb-[440px] sm:pb-[390px]"><MapContainer center={TANGIER} zoom={13} zoomControl={false} className="h-full w-full"><TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/><MapTapHandler onMapTap={setMapPoint}/><Marker position={[pickup.lat, pickup.lng]} icon={riderIcon}/><Marker position={[dropoff.lat, dropoff.lng]} icon={dropoffIcon}/><Polyline positions={[[pickup.lat, pickup.lng], [dropoff.lat, dropoff.lng]]} pathOptions={{ color: "#B8860B", weight: 4, dashArray: "8 9", opacity: 0.9 }}/></MapContainer></div>
      <button onClick={() => setProfileOpen((open) => !open)} aria-label="ملف الزبون" className="absolute right-4 top-[138px] z-[600] grid h-12 w-12 place-items-center overflow-hidden rounded-full border-[3px] border-[#B8860B] bg-[#F5F2EB] text-[#8b6500] shadow-lg">{rider.avatar ? <img src={rider.avatar} alt="الصورة الشخصية" className="h-full w-full object-cover"/> : <UserRound size={20}/>}</button>
      <button onClick={onLogout} className="absolute right-[70px] top-[144px] z-[600] rounded-xl border border-[#B8860B] bg-[#F5F2EB] px-3 py-2 text-[10px] font-black shadow">تسجيل الخروج</button>
      {profileOpen && <div className="absolute left-4 top-[136px] z-[650] w-[min(330px,calc(100%-32px))] rounded-2xl border-2 border-[#B8860B] bg-[#F5F2EB] p-4 shadow-2xl"><div className="mb-3 flex items-center justify-between"><h2 className="font-black">ملف الزبون</h2><button onClick={() => setProfileOpen(false)} aria-label="إغلاق" className="grid h-8 w-8 place-items-center rounded-full bg-white"><X size={16}/></button></div><div className="mb-3 flex items-center gap-3"><label className="relative grid h-16 w-16 cursor-pointer place-items-center overflow-hidden rounded-full border-[3px] border-[#B8860B] bg-white text-[#8b6500]">{rider.avatar ? <img src={rider.avatar} alt="معاينة الصورة الشخصية" className="h-full w-full object-cover"/> : <UserRound size={24}/>}<input type="file" accept="image/*" className="hidden" onChange={async (event) => { const input = event.currentTarget; const file = input.files?.[0]; input.value = ""; if (file) updateRider({ avatar: await imageData(file) }); }}/></label><div className="min-w-0 flex-1"><div className="text-xs font-black">صورة الحساب</div><div className="text-[10px] font-bold text-[#746b57]">اضغط للصورة أو استبدالها</div></div>{rider.avatar && <button onClick={() => updateRider({ avatar: "" })} className="rounded-lg border border-red-200 bg-white px-2 py-1.5 text-[10px] font-black text-red-700">حذف</button>}</div><div className="space-y-2"><label className="block text-[10px] font-bold text-[#746b57]">الاسم الكامل<input value={rider.fullName} onChange={(event) => updateRider({ fullName: event.target.value })} className="mt-1 w-full rounded-xl border border-[#d9d2c3] bg-white px-3 py-2 text-sm font-bold text-[#111] outline-none focus:border-[#B8860B]"/></label><label className="block text-[10px] font-bold text-[#746b57]">رقم الهاتف<input value={rider.phone} onChange={(event) => updateRider({ phone: event.target.value })} inputMode="tel" className="mt-1 w-full rounded-xl border border-[#d9d2c3] bg-white px-3 py-2 text-sm font-bold text-[#111] outline-none focus:border-[#B8860B]"/></label><label className="block text-[10px] font-bold text-[#746b57]">المدينة<input value={rider.city} onChange={(event) => updateRider({ city: event.target.value })} className="mt-1 w-full rounded-xl border border-[#d9d2c3] bg-white px-3 py-2 text-sm font-bold text-[#111] outline-none focus:border-[#B8860B]"/></label></div></div>}
      <div className="absolute left-4 top-[82px] z-[400] rounded-2xl border border-[#B8860B]/30 bg-[#F5F2EB]/95 px-3 py-2 text-[11px] font-bold shadow-lg backdrop-blur"><span className="text-[#8b6500]">اضغط على الخريطة لتحديد</span><br/><span>{activePoint === "pickup" ? "● نقطة الانطلاق" : "● وجهتك"}</span></div>
      <button onClick={() => { setPickup(initialPickup); setDropoff(initialDropoff); }} aria-label="إعادة ضبط الخريطة" className="absolute left-4 top-[150px] z-[400] grid h-11 w-11 place-items-center rounded-2xl border-2 border-[#B8860B] bg-[#F5F2EB] text-[#8b6500] shadow-lg"><LocateFixed size={20}/></button>
      <section className="absolute inset-x-0 bottom-0 z-[450] rounded-t-[30px] border-x-[3px] border-t-[3px] border-[#B8860B] bg-[#F5F2EB] px-4 pb-[max(18px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-10px_40px_rgba(17,17,17,0.16)] sm:mx-auto sm:max-w-[520px] sm:bottom-4 sm:rounded-[30px] sm:border-[3px]"><div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#B8860B]/50 sm:hidden"/>
        <div className="mb-3 flex items-center justify-between"><div><p className="text-[11px] font-bold tracking-wide text-[#776b50]">رحلتك فطنجة</p><h1 className="text-lg font-black">فين غادي نمشيو؟</h1></div><div className="flex items-center gap-1 rounded-xl bg-white px-2.5 py-2 text-[10px] font-bold text-[#776b50]"><ShieldCheck size={15} className="text-[#B8860B]"/>سياقة موثوقة</div></div>
        <div className="relative mb-3 space-y-2"><div className="absolute right-[15px] top-[27px] h-[27px] border-r border-dashed border-[#B8860B]/60"/><button onClick={() => setActivePoint("pickup")} className={`flex w-full items-center gap-3 rounded-2xl border bg-white px-3 py-2.5 text-right transition ${activePoint === "pickup" ? "border-[#B8860B] ring-1 ring-[#B8860B]/30" : "border-[#e3dfd5]"}`}><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#B8860B]/10 text-[#9b7100]"><ArrowUp size={15}/></span><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold text-[#84775b]">نقطة الانطلاق</span><input aria-label="نقطة الانطلاق" value={pickup.label} onChange={(event) => setPickup({ ...pickup, label: event.target.value })} className="w-full bg-transparent text-sm font-bold outline-none"/></span><MapPin size={17} className="text-[#B8860B]"/></button><button onClick={() => setActivePoint("dropoff")} className={`flex w-full items-center gap-3 rounded-2xl border bg-white px-3 py-2.5 text-right transition ${activePoint === "dropoff" ? "border-[#B8860B] ring-1 ring-[#B8860B]/30" : "border-[#e3dfd5]"}`}><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#111111]/[0.06] text-[#111111]"><ArrowDown size={15}/></span><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold text-[#84775b]">الوجهة ديالك</span><input aria-label="الوجهة ديالك" value={dropoff.label} onChange={(event) => setDropoff({ ...dropoff, label: event.target.value })} className="w-full bg-transparent text-sm font-bold outline-none"/></span><MapPin size={17} className="text-[#111111]"/></button></div>
        <div className="mb-3 flex items-center justify-between gap-3"><div className="flex rounded-xl border border-[#ded8ca] bg-white p-1"><button onClick={() => setTripType("oneway")} className={`rounded-lg px-3 py-2 text-xs font-extrabold transition ${tripType === "oneway" ? "bg-[#B8860B] text-white shadow-sm" : "text-[#756b55]"}`}>ذهاب فقط</button><button onClick={() => setTripType("roundtrip")} className={`rounded-lg px-3 py-2 text-xs font-extrabold transition ${tripType === "roundtrip" ? "bg-[#B8860B] text-white shadow-sm" : "text-[#756b55]"}`}>ذهاب وإياب</button></div><div className="text-left"><div className="text-[10px] font-bold text-[#776b50]">المسافة التقريبية</div><div className="text-sm font-black">{distanceKm.toFixed(1)} <span className="text-[11px]">كم</span></div></div></div>
        <div className="mb-3 flex items-center justify-between rounded-2xl bg-[#eae4d6] px-4 py-2.5"><div><div className="text-[10px] font-bold text-[#776b50]">الثمن التقديري</div><div className="text-xs font-bold">شامل {tripType === "roundtrip" ? "الذهاب والإياب" : "الذهاب"}</div></div><div className="flex items-baseline gap-1"><span className="text-2xl font-black text-[#8b6500]">{fare}</span><span className="text-xs font-extrabold">MAD</span></div></div>
        <button onClick={requestRide} className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#9b7100] bg-[#B8860B] py-3.5 text-base font-black text-white shadow-[0_4px_0_#8b6500] transition active:translate-y-1 active:shadow-none"><Navigation size={18} fill="currentColor"/>اطلب سيارة دابا</button>
        {currentRide && <div className="mt-3 rounded-xl border border-[#d9d2c3] bg-white p-2.5"><div className="flex items-center justify-between gap-2"><div className="flex min-w-0 items-center gap-2"><div className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full border border-[#B8860B] bg-[#F5F2EB]">{currentRide.rider.avatar ? <img src={currentRide.rider.avatar} alt="صورة الزبون" className="h-full w-full object-cover"/> : <UserRound size={15}/>}</div><div className="min-w-0"><div className="truncate text-[10px] font-black">{currentRide.status === "accepted" ? "السائق قبل الرحلة" : currentRide.status === "negotiating" ? "تفاوض على الثمن" : "كنقلبو على سائق"}</div><div className="text-[10px] font-bold text-[#746b57]">الثمن الحالي: {currentRide.currentFare} MAD</div></div></div><button onClick={acceptFare} className="rounded-lg bg-[#B8860B] px-2.5 py-2 text-[10px] font-black text-white"><Check size={13} className="ml-1 inline"/>موافق</button></div><div className="mt-2 flex items-center gap-1">{EMOJIS.map((emoji) => <button key={emoji} onClick={() => void sendEmoji(emoji)} className="grid h-8 w-8 place-items-center rounded-lg bg-[#F5F2EB] text-base">{emoji}</button>)}<input value={offerText} onChange={(event) => setOfferText(event.target.value)} type="number" min="1" placeholder="عرض مضاد MAD" className="min-w-0 flex-1 rounded-lg border border-[#ded8ca] bg-[#F5F2EB] px-2 py-2 text-[10px] font-bold"/><button onClick={riderOffer} className="rounded-lg bg-[#111111] px-2.5 py-2 text-[10px] font-black text-white">عرض</button></div></div>}
      </section>
      {notice && <div role="status" className="absolute bottom-[420px] left-1/2 z-[700] w-[calc(100%-32px)] max-w-sm -translate-x-1/2 rounded-2xl border border-[#B8860B] bg-[#111111] px-4 py-3 text-center text-sm font-bold text-white shadow-xl sm:bottom-[430px]">{notice}</div>}
    </section>
  </main>;
};

export default Index;
