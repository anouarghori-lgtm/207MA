import { useRef, useState } from "react";
import { Check, FileImage, RotateCcw, Trash2, UploadCloud, X, ZoomIn, ZoomOut } from "lucide-react";

export const documentSlots = [
  { key: "cinFront", label: "البطاقة الوطنية · الوجه الأمامي" },
  { key: "cinBack", label: "البطاقة الوطنية · الوجه الخلفي" },
  { key: "license", label: "رخصة السياقة" },
  { key: "registration", label: "البطاقة الرمادية" },
  { key: "insurance", label: "شهادة التأمين" },
  { key: "driverPhoto", label: "صورة السائق" },
  { key: "vehicleFront", label: "صورة السيارة - من الأمام" },
  { key: "vehicleBack", label: "صورة السيارة - من الخلف" },
  { key: "vehicleSide", label: "صورة السيارة - من الجنب" },
] as const;
export type DocumentKey = typeof documentSlots[number]["key"];
export type DriverDocument = { image: string; status: "review" | "approved" | "rejected" };
export type DriverDocuments = Partial<Record<DocumentKey, DriverDocument>>;
type Props = { documents: DriverDocuments; onChange: (documents: DriverDocuments) => void; mode: "driver" | "admin"; submittedAt?: string; onSubmit?: () => void; canSubmit?: boolean; onPreview?: (image: string, title: string) => void };
const labelFor = (status?: DriverDocument["status"]) => status === "approved" ? "مقبول" : status === "rejected" ? "مرفوض" : "قيد المراجعة";
const statusClass = (status?: DriverDocument["status"]) => status === "approved" ? "bg-emerald-100 text-emerald-800" : status === "rejected" ? "bg-red-100 text-red-800" : "bg-[#B8860B]/15 text-[#775700]";

const compressImage = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error("تعذر قراءة الصورة"));
  reader.onload = () => {
    const image = new Image();
    image.onerror = () => reject(new Error("صيغة الصورة غير مدعومة"));
    image.onload = () => {
      const scale = Math.min(1, 1100 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.72));
    };
    image.src = String(reader.result);
  };
  reader.readAsDataURL(file);
});

const VehicleDocuments = ({ documents, onChange, mode, submittedAt, onSubmit, canSubmit = true, onPreview }: Props) => {
  const inputs = useRef<Partial<Record<DocumentKey, HTMLInputElement | null>>>({});
  const [preview, setPreview] = useState<{ image: string; title: string } | null>(null);
  const [zoom, setZoom] = useState(1);
  const complete = documentSlots.filter((slot) => Boolean(documents[slot.key]?.image)).length;
  const approved = documentSlots.every((slot) => documents[slot.key]?.status === "approved");
  const setDocumentStatus = (key: DocumentKey, status: DriverDocument["status"]) => {
    const current = documents[key];
    if (current) onChange({ ...documents, [key]: { ...current, status } });
  };

  return <div className="space-y-3">
    <div className="flex items-center justify-between rounded-xl bg-[#F5F2EB] px-3 py-2"><span className="text-xs font-black">اكتمال الملف</span><span className={`rounded-full px-2.5 py-1 text-[10px] font-black ${complete === documentSlots.length ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>{complete}/{documentSlots.length} مكتملة</span></div>
    {documentSlots.map(({ key, label }) => {
      const doc = documents[key];
      return <article key={key} className="rounded-xl border border-[#e7e1d5] bg-[#F5F2EB] p-3">
        <div className="flex items-center gap-3">{doc?.image && mode === "admin" ? <button type="button" aria-label={`تكبير ${label}`} onClick={() => { setPreview({ image: doc.image, title: label }); setZoom(1); onPreview?.(doc.image, label); }} className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-[#ded8ca] bg-white text-[#B8860B]"><img src={doc.image} alt={label} className="h-full w-full object-cover"/></button> : <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-[#ded8ca] bg-white text-[#B8860B]">{doc?.image ? <img src={doc.image} alt={label} className="h-full w-full object-cover"/> : <FileImage size={18}/>}</div>}<div className="min-w-0 flex-1"><div className="text-[11px] font-black leading-4">{label}</div><span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[9px] font-black ${doc ? statusClass(doc.status) : "bg-white text-[#746b57]"}`}>{doc ? labelFor(doc.status) : "ناقص"}</span></div>
          {mode === "driver" && <><button type="button" aria-label={doc ? `استبدال ${label}` : `رفع ${label}`} onClick={() => inputs.current[key]?.click()} className="grid h-9 w-9 place-items-center rounded-lg border border-[#B8860B] bg-white text-[#8b6500]">{doc ? <RotateCcw size={15}/> : <UploadCloud size={16}/>}</button>{doc && <button type="button" aria-label={`حذف ${label}`} onClick={() => { const next = { ...documents }; delete next[key]; onChange(next); }} className="grid h-9 w-9 place-items-center rounded-lg border border-red-200 bg-white text-red-700"><Trash2 size={15}/></button>}<input ref={(node) => { inputs.current[key] = node; }} type="file" accept="image/*" className="hidden" onChange={async (event) => { const input = event.currentTarget; const file = input.files?.[0]; input.value = ""; if (file) onChange({ ...documents, [key]: { image: await compressImage(file), status: "review" } }); }}/></>}
        </div>
        {mode === "admin" && doc && <div className="mt-3 grid grid-cols-3 gap-2"><button onClick={() => setDocumentStatus(key, "review")} className="rounded-lg border border-[#d9d2c3] bg-white py-2 text-[10px] font-black">قيد المراجعة</button><button onClick={() => setDocumentStatus(key, "approved")} className="flex items-center justify-center gap-1 rounded-lg border border-emerald-700 bg-emerald-700 py-2 text-[10px] font-black text-white"><Check size={13}/>مقبول</button><button onClick={() => setDocumentStatus(key, "rejected")} className="flex items-center justify-center gap-1 rounded-lg border border-red-700 bg-red-700 py-2 text-[10px] font-black text-white"><X size={13}/>مرفوض</button></div>}
      </article>;
    })}
    {mode === "driver" && <>
      {submittedAt && <div className="rounded-xl border border-[#B8860B]/40 bg-[#B8860B]/10 px-3 py-2 text-xs font-black text-[#775700]">تم إرسال جميع الوثائق للإدارة — في انتظار الموافقة <span className="mt-1 block text-[10px] font-bold">وقت الإرسال: {new Date(submittedAt).toLocaleString("ar-MA")}</span></div>}
      <button type="button" disabled={complete !== documentSlots.length || !canSubmit} onClick={onSubmit} className="w-full rounded-xl border-2 border-[#9b7100] bg-[#B8860B] py-3 text-sm font-black text-white shadow-sm transition enabled:hover:bg-[#9b7100] disabled:cursor-not-allowed disabled:border-[#b6aa8e] disabled:bg-[#d5cfbf] disabled:text-[#6c665a]">إرسال الوثائق للإدارة</button>
      {complete !== documentSlots.length && <p className="text-center text-[10px] font-bold text-[#746b57]">كمّل جميع الوثائق التسعة قبل الإرسال</p>}
      {!canSubmit && <p className="text-center text-[10px] font-bold text-[#746b57]">دخل الاسم الكامل ورقم الهاتف قبل الإرسال</p>}
    </>}
    {mode === "admin" && submittedAt && <div className="rounded-xl border border-[#B8860B]/40 bg-[#B8860B]/10 px-3 py-2 text-xs font-black text-[#775700]">تم إرسال جميع الوثائق للإدارة <span className="mt-1 block text-[10px] font-bold">وقت الإرسال: {new Date(submittedAt).toLocaleString("ar-MA")}</span></div>}
    {mode === "admin" && <p className={`text-[11px] font-black ${approved ? "text-emerald-800" : "text-[#775700]"}`}>{approved ? "الوثائق كاملة ومقبولة — يقدر السائق يتصل" : "باقي الوثائق ناقصة أو خاصها المصادقة — السائق ممنوع من الاتصال"}</p>}
    {preview && <div role="dialog" aria-modal="true" aria-label={`معاينة ${preview.title}`} onClick={() => setPreview(null)} className="fixed inset-0 z-[1200] grid place-items-center bg-[#111111]/80 p-4"><div onClick={(event) => event.stopPropagation()} className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-2 border-[#B8860B] bg-[#F5F2EB] p-3 shadow-2xl"><div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-black">{preview.title}</h3><div className="flex items-center gap-1"><button aria-label="تصغير" onClick={() => setZoom((value) => Math.max(0.5, value - 0.25))} className="grid h-9 w-9 place-items-center rounded-lg border border-[#d9d2c3] bg-white"><ZoomOut size={16}/></button><button aria-label="إعادة التكبير" onClick={() => setZoom(1)} className="rounded-lg border border-[#d9d2c3] bg-white px-2 py-2 text-xs font-black">{Math.round(zoom * 100)}%</button><button aria-label="تكبير" onClick={() => setZoom((value) => Math.min(3, value + 0.25))} className="grid h-9 w-9 place-items-center rounded-lg border border-[#d9d2c3] bg-white"><ZoomIn size={16}/></button><button aria-label="إغلاق" onClick={() => setPreview(null)} className="grid h-9 w-9 place-items-center rounded-lg bg-[#111111] text-white"><X size={17}/></button></div></div><div className="min-h-0 overflow-auto rounded-xl bg-[#ded8ca] p-2 text-center"><img src={preview.image} alt={preview.title} style={{ transform: `scale(${zoom})`, transformOrigin: "center center" }} className="mx-auto max-h-[76vh] max-w-full rounded-lg object-contain transition-transform"/></div></div></div>}
  </div>;
};

export default VehicleDocuments;
