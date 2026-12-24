import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, TileLayer, useMapEvents, Polyline } from "react-leaflet";
import L from "leaflet";
import { ArrowDown, ArrowUp, LocateFixed, MapPin, Navigation, ShieldCheck } from "lucide-react";
import "leaflet/dist/leaflet.css";

type Point = { lat: number; lng: number; label: string };
type FareConfig = { baseFare: number; perKm: number; minFare: number; roundTripMult: number };
type Ride = { id: string; pickup: Point; dropoff: Point; distanceKm: number; fare: number; tripType: "oneway" | "roundtrip"; createdAt: string };
type StoredData = { fares: FareConfig; rides: Ride[] };
const STORAGE_KEY = "207ma_app_v1";
const DEFAULT_FARES: FareConfig = { baseFare: 25, perKm: 4.5, minFare: 15, roundTripMult: 1.8 };
const TANGIER: [number, number] = [35.7595, -5.834];
const initialPickup: Point = { lat: 35.7595, lng: -5.834, label: "طنجة، وسط المدينة" };
const initialDropoff: Point = { lat: 35.776, lng: -5.812, label: "طنجة، المحطة" };

function makePin(color: string, glyph: string) {
  return L.divIcon({ className: "", html: `<div class="map-pin" style="--pin:${color}"><span>${glyph}</span></div>`, iconSize: [38, 46], iconAnchor: [19, 43] });
}
const pickupIcon = makePin("#B8860B", "P");
const dropoffIcon = makePin("#111111", "D");

function MapTapHandler({ onMapTap }: { onMapTap: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (event) => onMapTap(event.latlng.lat, event.latlng.lng) });
  return null;
}

function distanceBetween(a: Point, b: Point) {
  const rad = (n: number) => (n * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const value = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function RideMap({ pickup, dropoff, onMapTap }: { pickup: Point; dropoff: Point; onMapTap: (lat: number, lng: number) => void }) {
  return <MapContainer center={TANGIER} zoom={13} zoomControl={false} className="h-full w-full">
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
    <MapTapHandler onMapTap={onMapTap} />
    <Marker position={[pickup.lat, pickup.lng]} icon={pickupIcon} />
    <Marker position={[dropoff.lat, dropoff.lng]} icon={dropoffIcon} />
    <Polyline positions={[[pickup.lat, pickup.lng], [dropoff.lat, dropoff.lng]]} pathOptions={{ color: "#B8860B", weight: 4, dashArray: "8 9", opacity: 0.9 }} />
  </MapContainer>;
}

const Index = () => {
  const [pickup, setPickup] = useState(initialPickup);
  const [dropoff, setDropoff] = useState(initialDropoff);
  const [tripType, setTripType] = useState<"oneway" | "roundtrip">("oneway");
  const [activePoint, setActivePoint] = useState<"pickup" | "dropoff">("pickup");
  const [notice, setNotice] = useState("");
  const [stored, setStored] = useState<StoredData>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      return { fares: { ...DEFAULT_FARES, ...parsed?.fares }, rides: Array.isArray(parsed?.rides) ? parsed.rides : [] };
    } catch { return { fares: DEFAULT_FARES, rides: [] }; }
  });
  const distanceKm = useMemo(() => distanceBetween(pickup, dropoff), [pickup, dropoff]);
  const fare = useMemo(() => {
    const { baseFare, perKm, minFare, roundTripMult } = stored.fares;
    const oneWay = Math.max(minFare, baseFare + distanceKm * perKm);
    return Math.round(oneWay * (tripType === "roundtrip" ? roundTripMult : 1));
  }, [distanceKm, stored.fares, tripType]);

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(stored)); }, [stored]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 3200); return () => window.clearTimeout(timer); }, [notice]);

  const setMapPoint = (lat: number, lng: number) => {
    const point = { lat, lng, label: `${lat.toFixed(4)}، ${lng.toFixed(4)}` };
    if (activePoint === "pickup") setPickup(point); else setDropoff(point);
  };
  const requestRide = () => {
    const ride: Ride = { id: crypto.randomUUID(), pickup, dropoff, distanceKm: Number(distanceKm.toFixed(1)), fare, tripType, createdAt: new Date().toISOString() };
    setStored((current) => ({ ...current, rides: [ride, ...current.rides] }));
    setNotice("تسجّل طلبك بنجاح — كنوجدولك السيارة دابا");
  };

  return <main dir="rtl" className="min-h-screen bg-[#F5F2EB] text-[#111111] font-sans">
    <header className="absolute inset-x-0 top-0 z-[500] flex h-[66px] items-center justify-between border-b-[3px] border-[#B8860B] bg-[#F5F2EB]/95 px-5 shadow-sm backdrop-blur-sm">
      <div className="flex items-center gap-2"><div className="grid h-9 w-9 place-items-center rounded-xl bg-[#B8860B] text-white"><Navigation size={20} strokeWidth={2.8} /></div><span className="text-[22px] font-black tracking-[0.08em]">207MA</span></div>
      <div className="flex items-center gap-1.5 rounded-full border border-[#B8860B]/40 bg-white/70 px-3 py-1.5 text-xs font-bold"><span className="h-2 w-2 rounded-full bg-emerald-500"/>طنجة</div>
    </header>
    <section className="relative h-[100dvh] min-h-[720px] overflow-hidden border-x-4 border-[#B8860B]">
      <div className="absolute inset-0 pt-[66px] pb-[440px] sm:pb-[390px]"><RideMap pickup={pickup} dropoff={dropoff} onMapTap={setMapPoint} /></div>
      <div className="absolute left-4 top-[82px] z-[400] rounded-2xl border border-[#B8860B]/30 bg-[#F5F2EB]/95 px-3 py-2 text-[11px] font-bold shadow-lg backdrop-blur"><span className="text-[#8b6500]">اضغط على الخريطة لتحديد</span><br/><span>{activePoint === "pickup" ? "● نقطة الانطلاق" : "● وجهتك"}</span></div>
      <button onClick={() => { setPickup(initialPickup); setDropoff(initialDropoff); }} aria-label="إعادة ضبط الخريطة" className="absolute left-4 top-[150px] z-[400] grid h-11 w-11 place-items-center rounded-2xl border-2 border-[#B8860B] bg-[#F5F2EB] text-[#8b6500] shadow-lg"><LocateFixed size={20}/></button>
      <section className="absolute inset-x-0 bottom-0 z-[450] rounded-t-[30px] border-x-[3px] border-t-[3px] border-[#B8860B] bg-[#F5F2EB] px-4 pb-[max(18px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-10px_40px_rgba(17,17,17,0.16)] sm:mx-auto sm:max-w-[520px] sm:bottom-4 sm:rounded-[30px] sm:border-[3px]">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#B8860B]/50 sm:hidden"/>
        <div className="mb-3 flex items-center justify-between"><div><p className="text-[11px] font-bold tracking-wide text-[#776b50]">رحلتك فطنجة</p><h1 className="text-lg font-black">فين غادي نمشيو؟</h1></div><div className="flex items-center gap-1 rounded-xl bg-white px-2.5 py-2 text-[10px] font-bold text-[#776b50]"><ShieldCheck size={15} className="text-[#B8860B]"/>سياقة موثوقة</div></div>
        <div className="relative mb-3 space-y-2">
          <div className="absolute right-[15px] top-[27px] h-[27px] border-r border-dashed border-[#B8860B]/60"/>
          <button onClick={() => setActivePoint("pickup")} className={`flex w-full items-center gap-3 rounded-2xl border bg-white px-3 py-2.5 text-right transition ${activePoint === "pickup" ? "border-[#B8860B] ring-1 ring-[#B8860B]/30" : "border-[#e3dfd5]"}`}><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#B8860B]/10 text-[#9b7100]"><ArrowUp size={15}/></span><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold text-[#84775b]">نقطة الانطلاق</span><input aria-label="نقطة الانطلاق" value={pickup.label} onChange={(e) => setPickup({ ...pickup, label: e.target.value })} className="w-full bg-transparent text-sm font-bold outline-none"/></span><MapPin size={17} className="text-[#B8860B]"/></button>
          <button onClick={() => setActivePoint("dropoff")} className={`flex w-full items-center gap-3 rounded-2xl border bg-white px-3 py-2.5 text-right transition ${activePoint === "dropoff" ? "border-[#B8860B] ring-1 ring-[#B8860B]/30" : "border-[#e3dfd5]"}`}><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#111111]/[0.06] text-[#111111]"><ArrowDown size={15}/></span><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold text-[#84775b]">الوجهة ديالك</span><input aria-label="الوجهة ديالك" value={dropoff.label} onChange={(e) => setDropoff({ ...dropoff, label: e.target.value })} className="w-full bg-transparent text-sm font-bold outline-none"/></span><MapPin size={17} className="text-[#111111]"/></button>
        </div>
        <div className="mb-3 flex items-center justify-between gap-3"><div className="flex rounded-xl border border-[#ded8ca] bg-white p-1"><button onClick={() => setTripType("oneway")} className={`rounded-lg px-3 py-2 text-xs font-extrabold transition ${tripType === "oneway" ? "bg-[#B8860B] text-white shadow-sm" : "text-[#756b55]"}`}>ذهاب فقط</button><button onClick={() => setTripType("roundtrip")} className={`rounded-lg px-3 py-2 text-xs font-extrabold transition ${tripType === "roundtrip" ? "bg-[#B8860B] text-white shadow-sm" : "text-[#756b55]"}`}>ذهاب وإياب</button></div><div className="text-left"><div className="text-[10px] font-bold text-[#776b50]">المسافة التقريبية</div><div className="text-sm font-black">{distanceKm.toFixed(1)} <span className="text-[11px]">كم</span></div></div></div>
        <div className="mb-3 flex items-center justify-between rounded-2xl bg-[#eae4d6] px-4 py-2.5"><div><div className="text-[10px] font-bold text-[#776b50]">الثمن التقديري</div><div className="text-xs font-bold">شامل {tripType === "roundtrip" ? "الذهاب والإياب" : "الذهاب"}</div></div><div className="flex items-baseline gap-1"><span className="text-2xl font-black text-[#8b6500]">{fare}</span><span className="text-xs font-extrabold">MAD</span></div></div>
        <button onClick={requestRide} className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#9b7100] bg-[#B8860B] py-3.5 text-base font-black text-white shadow-[0_4px_0_#8b6500] transition active:translate-y-1 active:shadow-none"><Navigation size={18} fill="currentColor"/>اطلب سيارة دابا</button>
      </section>
      {notice && <div role="status" className="absolute bottom-[420px] left-1/2 z-[600] w-[calc(100%-32px)] max-w-sm -translate-x-1/2 rounded-2xl border border-[#B8860B] bg-[#111111] px-4 py-3 text-center text-sm font-bold text-white shadow-xl sm:bottom-[430px]">{notice}</div>}
    </section>
  </main>;
};

export default Index;
