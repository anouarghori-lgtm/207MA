import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, Marker, Polyline, TileLayer } from "react-leaflet";
import L from "leaflet";
import { ArrowRight, Bell, BellOff, Check, CheckCheck, ChevronDown, CircleDollarSign, MapPin, Navigation, Power, Trash2, UserRound } from "lucide-react";
import VehicleDocuments, { documentSlots, type DriverDocuments } from "@/components/VehicleDocuments";
import { getProfile, upsertProfile, uploadDriverDocument, getDriverDocuments, listRides, updateRide, subscribeRidesRealtime } from "@/lib/ridesService";
import "leaflet/dist/leaflet.css";

type Point = { lat: number; lng: number; label: string };
type RiderProfile = { fullName: string; phone: string; city: string; avatar: string };
type Negotiation = { id: string; speaker: "rider" | "driver"; kind: "offer" | "accept" | "emoji"; amount?: number; emoji?: string; at: string };
type Ride = { id: string; pickup: Point; dropoff: Point; distanceKm: number; fare: number; currentFare?: number; agreedFare?: number; tripType: "oneway" | "roundtrip"; createdAt: string; status?: "pending" | "negotiating" | "accepted" | "completed"; rider?: RiderProfile; negotiationHistory?: Negotiation[]; riderConfirmed?: boolean; driverConfirmed?: boolean };
type DriverData = { online: boolean; alerts: boolean; approval: "review" | "approved" | "rejected"; docs: string[]; documents?: DriverDocuments; submittedForReview?: boolean; submittedAt?: string; fullName?: string; phone?: string; suspended?: boolean; reviewConfirmedAt?: string; lockedApproved?: boolean; balance: number; completed: number; activeRideId: string | null; stage: "pickup" | "dropoff" | "trip" | "done"; offer: number; driverConfirmed: boolean; riderConfirmed: boolean };
const center: [number, number] = [35.7595, -5.834];
const defaultDriver: DriverData = { online: false, alerts: true, approval: "review", docs: [], documents: {}, submittedForReview: false, submittedAt: undefined, fullName: "", phone: "", suspended: false, balance: 0, completed: 0, activeRideId: null, stage: "pickup", offer: 0, driverConfirmed: false, riderConfirmed: false };
const USER_ID_KEY = "207ma_driver_id";

function getDriverUserId(): string {
  let id = localStorage.getItem(USER_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(USER_ID_KEY, id);
  }
  return id;
}

const pin = (color: string, label: string) => L.divIcon({ className: "", html: `<div style="width:34px;height:34px;border:3px solid #F5F2EB;border-radius:50% 50% 50% 8px;background:${color};color:white;display:grid;place-items:center;font:bold 12px Arial;transform:rotate(-45deg);box-shadow:0 3px 10px #1115"><span style="transform:rotate(45deg)">${label}</span></div>`, iconSize: [34, 42], iconAnchor: [17, 40] });
const riderPin = (rider?: RiderProfile) => { const avatar = rider?.avatar?.startsWith("data:image/") ? rider.avatar : ""; const initials = (rider?.fullName || "").trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").replace(/[&<>"']/g, "") || "207"; const content = avatar ? `<img src="${avatar}" style="width:100%;height:100%;object-fit:cover;border-radius:9999px"/>` : `<span style="font:bold 13px Arial;color:#111">${initials}</span>`; return L.divIcon({ className: "", html: `<div style="width:42px;height:42px;border:3px solid #B8860B;border-radius:9999px;background:#F5F2EB;display:grid;place-items:center;overflow:hidden;box-shadow:0 3px 12px #1115">${content}</div>`, iconSize: [42, 42], iconAnchor: [21, 21] }); };
const dropPin = pin("#111111", "D");

const Driver = ({ onLogout }: { onLogout: () => void }) => {
  const userId = useMemo(() => getDriverUserId(), []);
  const [driver, setDriver] = useState<DriverData>(defaultDriver);
  const [toast, setToast] = useState("");
  const [offerText, setOfferText] = useState("");
  const [driverLocation, setDriverLocation] = useState<Point>({ lat: center[0], lng: center[1], label: "طنجة" });
  const [routePoints, setRoutePoints] = useState<[number, number][]>([]);
  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const audioRef = useRef<AudioContext | null>(null);
  const notifiedRide = useRef<string | null>(null);
  const profileSaveTimer = useRef<number | null>(null);

  const documentsApproved = documentSlots.every((slot) => driver.documents?.[slot.key]?.status === "approved");
  const profileComplete = Boolean(driver.fullName?.trim() && driver.phone?.trim());
  const readyForDispatch = Boolean(driver.lockedApproved && driver.approval === "approved" && documentsApproved && profileComplete && !driver.suspended);
  const activeRide = rides.find((ride) => ride.id === driver.activeRideId) ?? null;
  const pickupPin = riderPin(activeRide?.rider);
  const incomingRide = driver.online && readyForDispatch ? rides.find((ride) => ride.id !== driver.activeRideId && ride.status !== "accepted" && ride.status !== "completed") ?? null : null;

  const refreshRides = useCallback(async () => {
    try {
      const data = await listRides();
      setRides((data as unknown as Ride[]).filter((ride) => !ride.rider || ride.rider.phone !== driver.phone));
    } catch { setRides([]); }
  }, [driver.phone]);

  useEffect(() => {
    const load = async () => {
      try {
        const profile = await getProfile(userId);
        if (profile) {
          setDriver((current) => ({ ...defaultDriver, ...current, ...(profile as unknown as Partial<DriverData>) }));
        }
        const docs = await getDriverDocuments(userId);
        if (docs.length > 0) {
          const docMap: DriverDocuments = {};
          for (const doc of docs) {
            const key = doc.doc_type as keyof DriverDocuments;
            if (key) docMap[key] = { image: doc.file_url, status: (doc.status as "review" | "approved" | "rejected") || "review" };
          }
          setDriver((current) => ({ ...current, documents: docMap }));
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

  useEffect(() => {
    const agreedRide = rides.find((ride) => ride.status === "accepted" && ride.driverConfirmed && ride.riderConfirmed);
    if (agreedRide && !driver.activeRideId) {
      setDriver({ ...driver, activeRideId: agreedRide.id, stage: "pickup", offer: agreedRide.agreedFare ?? agreedRide.currentFare ?? agreedRide.fare });
    }
  }, [rides, driver.activeRideId]);

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition((position) => setDriverLocation({ lat: position.coords.latitude, lng: position.coords.longitude, label: "موقعي" }));
  }, []);

  useEffect(() => {
    if (!activeRide) { setRoutePoints([]); return; }
    const start = driver.stage === "pickup" ? driverLocation : activeRide.pickup;
    const end = driver.stage === "pickup" ? activeRide.pickup : activeRide.dropoff;
    const fallback: [number, number][] = [[start.lat, start.lng], [end.lat, end.lng]];
    const controller = new AbortController();
    setRoutePoints(fallback);
    fetch(`https://router.project-osrm.org/route/v1/driving/${start.lng},${start.lat};${end.lng},${end.lat}?overview=full&geometries=geojson`, { signal: controller.signal })
      .then((response) => response.json())
      .then((result: { routes?: { geometry?: { coordinates?: [number, number][] } }[] }) => {
        const coordinates = result.routes?.[0]?.geometry?.coordinates;
        if (coordinates?.length) setRoutePoints(coordinates.map(([lng, lat]) => [lat, lng]));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [activeRide, driver.stage, driverLocation]);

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

  const updateDriver = (changes: Partial<DriverData>) => {
    setDriver((current) => {
      const next = { ...defaultDriver, ...current, ...changes };
      if (profileSaveTimer.current) window.clearTimeout(profileSaveTimer.current);
      profileSaveTimer.current = window.setTimeout(() => {
        void upsertProfile({ id: userId, role: "driver", ...next }).catch(() => undefined);
      }, 600);
      return next;
    });
  };

  useEffect(() => {
    if (driver.online && !readyForDispatch) updateDriver({ online: false });
  }, [driver.online, readyForDispatch]);

  const toggleOnline = () => {
    if (!driver.online && !readyForDispatch) { setToast("خاص موافقة الإدارة النهائية على الملف قبل الاتصال"); return; }
    updateDriver({ online: !driver.online });
  };

  const updateProfile = (changes: { fullName?: string; phone?: string }) => updateDriver({ ...changes, approval: "review", online: false, submittedForReview: false, submittedAt: undefined, reviewConfirmedAt: undefined, lockedApproved: false });

  const updateDocuments = async (documents: DriverDocuments) => {
    updateDriver({ documents, approval: "review", online: false, submittedForReview: false, submittedAt: undefined, reviewConfirmedAt: undefined, lockedApproved: false });
    try {
      for (const [key, doc] of Object.entries(documents)) {
        if (doc?.image && doc.status === "review") {
          const file = await fetch(doc.image).then((r) => r.blob()).then((blob) => new File([blob], `${key}-${Date.now()}.jpg`, { type: "image/jpeg" }));
          await uploadDriverDocument(userId, key, file);
        }
      }
    } catch { setToast("تعذر رفع بعض الوثائق"); }
  };

  const submitDocuments = async () => {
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

  const startIncomingRide = async () => {
    if (!incomingRide) return;
    const fare = incomingRide.currentFare ?? incomingRide.fare;
    const agreed = Boolean(incomingRide.riderConfirmed);
    updateDriver({ ...(agreed ? { activeRideId: incomingRide.id, stage: "pickup" as const } : {}), offer: fare, driverConfirmed: true, riderConfirmed: agreed });
    try {
      await updateRide(incomingRide.id, { status: agreed ? "accepted" : incomingRide.status, driverConfirmed: true, agreedFare: agreed ? fare : incomingRide.agreedFare });
      void refreshRides();
    } catch { setToast("تعذر قبول الرحلة"); }
    setToast(agreed ? "تأكد الثمن — التوجه للزبون" : "أكدتي الثمن ديالك — كنتسناو موافقة الزبون");
  };

  const negotiationRide = activeRide || incomingRide;

  const pushNegotiation = async (entry: Negotiation, updates: Partial<Ride>) => {
    if (!negotiationRide) return;
    try {
      await updateRide(negotiationRide.id, { ...updates, negotiationHistory: [...(negotiationRide.negotiationHistory ?? []), entry] });
      void refreshRides();
    } catch { setToast("تعذر إرسال التفاوض"); }
  };

  const sendDriverOffer = async () => {
    const amount = Number(offerText);
    if (!negotiationRide || !Number.isFinite(amount) || amount < 1) return;
    await pushNegotiation({ id: crypto.randomUUID(), speaker: "driver", kind: "offer", amount, at: new Date().toISOString() }, { currentFare: amount, status: "negotiating", riderConfirmed: false, driverConfirmed: true, agreedFare: undefined });
    updateDriver({ offer: amount, driverConfirmed: true, riderConfirmed: false });
    setOfferText("");
  };

  const acceptRiderOffer = async () => {
    if (!negotiationRide) return;
    const fare = negotiationRide.currentFare ?? negotiationRide.fare;
    const agreed = Boolean(negotiationRide.riderConfirmed);
    await pushNegotiation({ id: crypto.randomUUID(), speaker: "driver", kind: "accept", amount: fare, at: new Date().toISOString() }, { driverConfirmed: true, riderConfirmed: agreed, status: agreed ? "accepted" : negotiationRide.status, agreedFare: agreed ? fare : undefined, currentFare: fare });
    updateDriver({ offer: fare, driverConfirmed: true, riderConfirmed: agreed, ...(agreed ? { activeRideId: negotiationRide.id, stage: "pickup" as const } : {}) });
    setToast(agreed ? "تأكد الثمن من الطرفين — التوجه للزبون" : "أكدتي الثمن — كنتسناو تأكيد الزبون");
  };

  const sendEmoji = (emoji: string) => { if (activeRide) { void pushNegotiation({ id: crypto.randomUUID(), speaker: "driver", kind: "emoji", emoji, at: new Date().toISOString() }, {}); } };

  const continueRide = async () => {
    if (driver.stage === "pickup") { updateDriver({ stage: "dropoff" }); setToast("وصلتي للزبون — التوجه للوجهة"); }
    else if (driver.stage === "dropoff") { updateDriver({ stage: "trip" }); setToast("بدأت الرحلة نحو الوجهة"); }
    else { if (!activeRide) return; const fareAmount = driver.offer || activeRide.currentFare || activeRide.fare; updateDriver({ stage: "done", activeRideId: null, completed: driver.completed + 1, balance: driver.balance + fareAmount }); try { await updateRide(activeRide.id, { status: "completed" }); void refreshRides(); } catch { setToast("تعذر إنهاء الرحلة"); } setToast("سالِت الرحلة وتزاد الرصيد ديالك"); }
  };

  const adminStatus = driver.lockedApproved ? "مقبول وجاهز للعمل" : driver.approval === "rejected" ? "مرفوض" : "قيد المراجعة";

  return <main dir="rtl" className="min-h-screen bg-[#F5F2EB] font-sans text-[#111111]">
    <header className="sticky top-0 z-[500] flex h-[66px] items-center justify-between border-b-[3px] border-[#B8860B] bg-[#F5F2EB]/95 px-4 shadow-sm backdrop-blur">
      <div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#B8860B] text-white"><Navigation size={19}/></span><span className="text-xl font-black tracking-wider">207MA</span><span className="rounded-lg bg-[#111111] px-2 py-1 text-[10px] font-black text-white">السائق</span></div>
      <button onClick={toggleOnline} className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-xs font-black ${driver.online ? "border-emerald-700 bg-emerald-700 text-white" : "border-[#B8860B] bg-white text-[#111]"}`}><Power size={15}/>{driver.online ? "متصل" : "غير متصل"}</button>
    </header>
    <div className="mx-auto max-w-2xl space-y-4 px-4 pb-10 pt-4">
      {incomingRide && <section className="rounded-2xl border-2 border-[#B8860B] bg-white p-4 shadow-md"><div className="mb-3 flex items-center gap-3"><div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-[#B8860B] bg-[#F5F2EB]">{incomingRide.rider?.avatar ? <img src={incomingRide.rider.avatar} alt="صورة الزبون" className="h-full w-full object-cover"/> : <span className="font-black">{(incomingRide.rider?.fullName || "207").split(/\s+/).slice(0, 2).map((part) => part[0]).join("")}</span>}</div><div className="min-w-0 flex-1"><div className="font-black">{incomingRide.rider?.fullName || "طلب رحلة جديد"}</div><div dir="ltr" className="text-right text-[10px] font-bold text-[#746b57]">{incomingRide.rider?.phone || "—"}</div></div><span className="rounded-full bg-[#B8860B]/15 px-2.5 py-1 text-xs font-black">{incomingRide.currentFare ?? incomingRide.fare} MAD</span></div><div className="space-y-1 rounded-xl bg-[#F5F2EB] p-3 text-xs font-bold"><p><span className="text-[#8b6500]">فين كاين الزبون:</span> {incomingRide.pickup.label}</p><p><span className="text-[#8b6500]">فين باغي يمشي:</span> {incomingRide.dropoff.label}</p><p>{incomingRide.distanceKm} كم · التقديري {incomingRide.fare} MAD</p></div><div className="mt-3 flex gap-1">{["😅", "🤝", "😂", "💸", "😬", "😉"].map((emoji) => <button key={emoji} onClick={() => { if (incomingRide) void pushNegotiation({ id: crypto.randomUUID(), speaker: "driver", kind: "emoji", emoji, at: new Date().toISOString() }, {}); }} className="grid h-9 w-9 place-items-center rounded-lg bg-[#F5F2EB]">{emoji}</button>)}</div><div className="mt-2 flex gap-2"><input type="number" min="1" value={offerText} onChange={(event) => setOfferText(event.target.value)} placeholder="عرض مضاد MAD" className="min-w-0 flex-1 rounded-xl border border-[#d9d2c3] bg-[#F5F2EB] px-3 text-sm font-bold"/><button onClick={sendDriverOffer} className="rounded-xl bg-[#111] px-3 text-xs font-black text-white">إرسال عرض</button><button onClick={acceptRiderOffer} className="rounded-xl bg-[#B8860B] px-3 text-xs font-black text-white">قبول الثمن / أوكي</button></div><div className="mt-2 text-[10px] font-bold text-[#746b57]">{incomingRide.riderConfirmed ? "الزبون أكد الثمن — أكد أنت لفتح الخريطة" : incomingRide.driverConfirmed ? "أكدت الثمن — كنتسناو الزبون" : "الخريطة كتتحل من بعد موافقة الطرفين"}</div></section>}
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
      {incomingRide && !activeRide && <section className="rounded-2xl border-2 border-[#B8860B] bg-white p-4 shadow-md"><div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2"><div className="grid h-10 w-10 place-items-center overflow-hidden rounded-full border-2 border-[#B8860B] bg-[#F5F2EB]">{incomingRide.rider?.avatar ? <img src={incomingRide.rider.avatar} alt="صورة الزبون" className="h-full w-full object-cover"/> : <UserRound size={18}/>}</div><div><h2 className="font-black">{incomingRide.rider?.fullName || "طلب رحلة جديد"}</h2><p dir="ltr" className="text-right text-[10px] font-bold text-[#746b57]">{incomingRide.rider?.phone || ""} · {incomingRide.rider?.city || "طنجة"}</p></div></div><span className="rounded-full bg-[#B8860B]/15 px-2 py-1 text-xs font-black">{incomingRide.currentFare ?? incomingRide.fare} MAD</span></div><p className="text-xs font-bold">{incomingRide.pickup.label} <ArrowRight className="mx-1 inline" size={13}/> {incomingRide.dropoff.label}</p><div className="mt-1 text-[10px] font-bold text-[#746b57]">{incomingRide.distanceKm} كم · {incomingRide.tripType === "roundtrip" ? "ذهاب وإياب" : "ذهاب فقط"}</div><button onClick={startIncomingRide} className="mt-3 w-full rounded-xl bg-[#B8860B] py-3 text-sm font-black text-white">قبول الرحلة</button></section>}
      {activeRide && <section className="overflow-hidden rounded-2xl border-2 border-[#B8860B] bg-white shadow-md"><div className="flex items-center justify-between px-4 py-3"><div><div className="text-[10px] font-bold text-[#746b57]">المسار الحالي</div><h2 className="font-black">{driver.stage === "pickup" ? "التوجه للزبون" : "التوجه للوجهة"}</h2></div><span className="rounded-lg bg-[#F5F2EB] px-2 py-1 text-xs font-black">{driver.stage === "pickup" ? "1 / 2" : "2 / 2"}</span></div><div className="h-[230px]"><MapContainer center={center} zoom={13} zoomControl={false} className="h-full w-full"><TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/><Marker position={[activeRide.pickup.lat, activeRide.pickup.lng]} icon={pickupPin}/><Marker position={[activeRide.dropoff.lat, activeRide.dropoff.lng]} icon={dropPin}/><Polyline positions={routePoints} pathOptions={{ color: "#B8860B", weight: 5 }}/></MapContainer></div><div className="space-y-2 p-4"><p className="text-xs font-bold"><MapPin size={14} className="ml-1 inline text-[#B8860B]"/>{driver.stage === "pickup" ? activeRide.pickup.label : activeRide.dropoff.label}</p><button onClick={continueRide} className="w-full rounded-xl bg-[#B8860B] py-3 text-sm font-black text-white">{driver.stage === "pickup" ? "وصلت للزبون" : driver.stage === "dropoff" ? "بدأت الرحلة" : "إنهاء الرحلة"}</button></div></section>}
      {activeRide && <details className="group rounded-2xl border border-[#d9d2c3] bg-white p-4 shadow-sm"><summary className="flex cursor-pointer list-none items-center justify-between"><span className="font-black">تفاوض الثمن · {activeRide.rider?.fullName || "الزبون"}</span><span className="flex items-center gap-2"><span className="rounded-full bg-[#B8860B]/15 px-2 py-1 text-[10px] font-black">{activeRide.currentFare ?? activeRide.fare} MAD</span><ChevronDown size={17} className="text-[#8b6500] transition-transform group-open:rotate-180"/></span></summary><div className="mt-3"><div className="mb-3 flex flex-wrap gap-2">{["😅", "🤝", "😂", "💸", "😬", "😉"].map((emoji) => <button key={emoji} onClick={() => sendEmoji(emoji)} className="grid h-10 w-10 place-items-center rounded-xl border border-[#ded8ca] bg-[#F5F2EB] text-xl">{emoji}</button>)}</div><div className="max-h-28 space-y-1 overflow-y-auto">{(activeRide.negotiationHistory ?? []).slice(-5).map((item) => <div key={item.id} className={`rounded-lg px-2 py-1 text-[10px] font-bold ${item.speaker === "driver" ? "bg-[#B8860B]/10" : "bg-[#F5F2EB]"}`}>{item.kind === "emoji" ? `${item.speaker === "rider" ? "الزبون" : "السائق"}: ${item.emoji}` : item.kind === "accept" ? `تأكيد الثمن · ${item.amount} MAD` : `عرض ${item.speaker === "rider" ? "الزبون" : "السائق"}: ${item.amount} MAD`}</div>)}</div><div className="my-3 rounded-xl bg-[#F5F2EB] px-3 py-2 text-xs font-black">{activeRide.riderConfirmed ? "الزبون وافق على الثمن 🤝" : "الثمن المقترح: " + (activeRide.currentFare ?? activeRide.fare) + " MAD"}</div><div className="flex gap-2"><input inputMode="numeric" type="number" min="1" value={offerText} onChange={(event) => setOfferText(event.target.value)} placeholder="عرض مضاد MAD" className="min-w-0 flex-1 rounded-xl border border-[#d9d2c3] bg-[#F5F2EB] px-3 text-sm font-bold outline-none focus:border-[#B8860B]"/><button onClick={sendDriverOffer} className="rounded-xl bg-[#111111] px-3 text-xs font-black text-white">إرسال</button><button onClick={acceptRiderOffer} className="rounded-xl bg-[#B8860B] px-3 text-xs font-black text-white">قبول الثمن</button></div></div></details>}
      <details className="group rounded-2xl border border-[#d9d2c3] bg-white p-4 shadow-sm"><summary className="flex cursor-pointer list-none items-center justify-between"><span className="font-black">الطلبات المحفوظة</span><span className="flex items-center gap-2"><span className="rounded-full bg-[#B8860B]/15 px-2.5 py-1 text-[10px] font-black">{rides.length}</span><ChevronDown size={17} className="text-[#8b6500] transition-transform group-open:rotate-180"/></span></summary><p className="mt-1 text-[10px] font-bold text-[#746b57]">محفوظة في Supabase</p><div className="mt-3">{rides.length === 0 ? <p className="rounded-xl bg-[#F5F2EB] px-3 py-3 text-center text-xs font-bold text-[#746b57]">ما كايناش طلبات محفوظة دابا</p> : <div className="space-y-2">{rides.map((ride) => <div key={ride.id} className="flex items-center gap-3 rounded-xl bg-[#F5F2EB] p-3"><div className="min-w-0 flex-1"><div className="truncate text-xs font-black">{ride.pickup.label} ← {ride.dropoff.label}</div><div className="mt-1 text-[10px] font-bold text-[#746b57]">{ride.distanceKm} كم · {ride.fare} MAD</div></div><button aria-label="حذف الرحلة المحفوظة" onClick={() => { try { void updateRide(ride.id, { status: "completed" }); void refreshRides(); } catch { setToast("تعذر حذف الرحلة"); } }} className="grid h-9 w-9 place-items-center rounded-lg border border-red-200 bg-white text-red-700"><Trash2 size={16}/></button></div>)}</div>}</div></details>
      {driver.driverConfirmed && <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#746b57]"><Check size={14} className="text-emerald-700"/>التفاوض كيتسجل في Supabase</div>}
    </div>
    {toast && <div role="status" className="fixed bottom-4 left-1/2 z-[700] w-[calc(100%-32px)] max-w-sm -translate-x-1/2 rounded-2xl bg-[#111111] px-4 py-3 text-center text-sm font-bold text-white shadow-xl">{toast}</div>}
  </main>;
};

export default Driver;
