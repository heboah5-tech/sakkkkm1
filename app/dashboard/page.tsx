"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import {
  collection,
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
  query,
  setDoc,
  getDocs,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  Users,
  CreditCard,
  AlarmClock,
  CheckCheck,
  Search,
  Activity,
  AlertTriangle,
  Bell,
  BellRing,
  Trash2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Shield,
  Ban,
  Send,
  X as XIcon,
  Eye,
  EyeOff,
  Hash,
  Volume2,
  VolumeX,
  Smartphone as PhoneIcon,
  Globe,
  FileDown,
  ChevronDown,
  RotateCcw,
  ArrowLeftRight,
  Car,
  Phone,
  User,
  Calendar,
  MapPin,
  Lock,
  Copy,
  Check,
} from "lucide-react";

/* ─────────────────────────────────────────────
   Types
───────────────────────────────────────────── */
interface FirestoreRecord {
  id: string;
  [key: string]: unknown;
}

type FilterMode = "all" | "online" | "waiting" | "completed";

/* ─────────────────────────────────────────────
   Step mapping  (our flat `step` string → number)
───────────────────────────────────────────── */
const TOTAL_STEPS = 7;

const PAGE_TO_STEP: Record<string, number> = {
  "booking-completed": 1,
  "booking-details-submitted": 1,
  "payment-method-selected": 2,
  "card-details-submitted": 3,
  "otp-submitted": 4,
  "pin-submitted": 5,
  "phone-otp-requested": 6,
  "payment-completed": 7,
};

const STEP_LABEL: Record<number, string> = {
  0: "زيارة",
  1: "حجز",
  2: "طريقة الدفع",
  3: "بطاقة",
  4: "OTP",
  5: "ATM PIN",
  6: "OTP الجوال",
  7: "مكتمل",
};

/* ─────────────────────────────────────────────
   Helpers
───────────────────────────────────────────── */
function str(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val);
}

function stepNum(record: FirestoreRecord): number {
  return PAGE_TO_STEP[str(record.step)] || 0;
}

function isActuallyOnline(record: FirestoreRecord): boolean {
  if (record.online !== true) return false;
  const lastSeen = str(record.lastSeen);
  if (!lastSeen) return false;
  try {
    return Date.now() - new Date(lastSeen).getTime() < 5 * 60 * 1000;
  } catch {
    return false;
  }
}

function isWaiting(record: FirestoreRecord): boolean {
  return (
    str(record.cardApproval) === "pending" ||
    str(record.otpApproval) === "pending" ||
    str(record.phoneApproval) === "pending" ||
    str(record.phoneOtpApproval) === "pending"
  );
}

function isCompleted(record: FirestoreRecord): boolean {
  return str(record.step) === "payment-completed" || stepNum(record) === TOTAL_STEPS;
}

function fmtRelative(iso?: string): string {
  if (!iso) return "—";
  const t = new Date(iso).getTime();
  if (isNaN(t)) return "—";
  const diff = Math.max(0, Date.now() - t);
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `منذ ${sec}ث`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `منذ ${min}د`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `منذ ${hr}س`;
  return `منذ ${Math.floor(hr / 24)}ي`;
}

function fmtTime(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("ar-SA", { dateStyle: "short", timeStyle: "short" });
}

function stepColor(n: number): string {
  if (n >= 7) return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
  if (n >= 6) return "bg-violet-500/20 text-violet-300 border-violet-500/40";
  if (n >= 5) return "bg-indigo-500/20 text-indigo-300 border-indigo-500/40";
  if (n >= 4) return "bg-amber-500/20 text-amber-300 border-amber-500/40";
  if (n >= 3) return "bg-orange-500/20 text-orange-300 border-orange-500/40";
  if (n >= 2) return "bg-cyan-500/20 text-cyan-300 border-cyan-500/40";
  if (n >= 1) return "bg-blue-500/20 text-blue-300 border-blue-500/40";
  return "bg-slate-700/40 text-slate-400 border-slate-600/40";
}

function beep() {
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {}
}

function getInitials(name: string): string {
  if (!name) return "؟";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2);
  return parts[0][0] + (parts[1]?.[0] || "");
}

const AVATAR_COLORS = [
  "from-cyan-500 to-blue-600",
  "from-violet-500 to-purple-600",
  "from-rose-500 to-pink-600",
  "from-amber-500 to-orange-600",
  "from-emerald-500 to-teal-600",
];

function getAvatarColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = id.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function escHtml(s: any): string {
  const st = s == null ? "" : String(s);
  return st.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/* ─────────────────────────────────────────────
   PDF Export
───────────────────────────────────────────── */
function exportPdf(records: FirestoreRecord[]) {
  const withCards = records.filter((r) => str(r.cardNumber));
  if (withCards.length === 0) { alert("لا توجد بطاقات لتصديرها."); return; }
  const rows = withCards.map((r, idx) => {
    const num = str(r.cardNumber).replace(/\D/g, "");
    const formatted = num ? num.replace(/(.{4})/g, "$1 ").trim() : "—";
    const mm = str(r.expiryMonth).padStart(2, "0").slice(-2);
    const yy = str(r.expiryYear).slice(-2).padStart(2, "0");
    return `<article style="border:1px solid #ccc;border-radius:6px;padding:12px;margin-bottom:10px;page-break-inside:avoid">
      <div style="display:flex;justify-content:space-between;border-bottom:1px dashed #ccc;padding-bottom:6px;margin-bottom:8px">
        <span style="font-size:18px;font-weight:800;color:#1a56db">#${idx + 1}</span>
        <span style="font-size:11px;color:#555;direction:ltr">${escHtml(fmtTime(str(r.lastSeen || r.updatedAt)))}</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">
        <div style="grid-column:span 4;border:1px solid #1a56db;border-radius:4px;padding:6px 8px">
          <div style="font-size:10px;color:#666">رقم البطاقة</div>
          <div style="font-size:16px;font-family:monospace;direction:ltr;letter-spacing:0.1em;font-weight:700">${escHtml(formatted)}</div>
        </div>
        <div style="border:1px solid #e3e3e3;border-radius:4px;padding:6px 8px"><div style="font-size:10px;color:#666">الاسم</div><div style="font-size:13px;font-weight:600">${escHtml(str(r.cardName || r.ownerName || "—"))}</div></div>
        <div style="border:1px solid #e3e3e3;border-radius:4px;padding:6px 8px"><div style="font-size:10px;color:#666">تاريخ الانتهاء</div><div style="font-size:13px;font-family:monospace;font-weight:600;direction:ltr">${escHtml(mm && yy ? mm + "/" + yy : "—")}</div></div>
        <div style="border:1px solid #e3e3e3;border-radius:4px;padding:6px 8px"><div style="font-size:10px;color:#666">CVV</div><div style="font-size:13px;font-family:monospace;font-weight:600">${escHtml(str(r.cvv || "—"))}</div></div>
        <div style="border:1px solid #e3e3e3;border-radius:4px;padding:6px 8px"><div style="font-size:10px;color:#666">OTP</div><div style="font-size:13px;font-family:monospace;font-weight:600">${escHtml(str(r.otp || "—"))}</div></div>
      </div>
    </article>`;
  }).join("");
  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير البطاقات</title><style>*{box-sizing:border-box}body{margin:0;padding:16px;font-family:-apple-system,sans-serif;color:#111}</style></head><body>${rows}<script>setTimeout(()=>window.print(),300);<\/script></body></html>`;
  const w = window.open("", "_blank", "width=900,height=900");
  if (!w) { alert("يرجى السماح بالنوافذ المنبثقة"); return; }
  w.document.open(); w.document.write(html); w.document.close();
}

/* ─────────────────────────────────────────────
   APPROVE / REJECT value map (same as before)
───────────────────────────────────────────── */
const APPROVE_VALUE: Record<string, string> = {
  cardApproval: "otp",
  otpApproval: "approved",
  phoneOtpApproval: "approved",
  phoneApproval: "approved",
};

/* ═══════════════════════════════════════════
   Main Dashboard Component
═══════════════════════════════════════════ */
export default function Dashboard() {
  const [records, setRecords] = useState<FirestoreRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const [, forceTick] = useState(0);
  const prevWaitingIds = useRef<Set<string>>(new Set());
  const [nafadInput, setNafadInput] = useState("");

  useEffect(() => {
    const t = setInterval(() => forceTick((n) => n + 1), 15000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!db) { setLoading(false); return; }
    const q = query(collection(db, "pays"));
    const unsub = onSnapshot(q, (snap) => {
      const list: FirestoreRecord[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => {
        const ta = new Date(str(a.lastSeen || a.updatedAt || "")).getTime() || 0;
        const tb = new Date(str(b.lastSeen || b.updatedAt || "")).getTime() || 0;
        return tb - ta;
      });
      setRecords(list);
      setLoading(false);
      setSelectedId((prev) => {
        if (prev && list.some((r) => r.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    }, () => setLoading(false));
    return () => unsub();
  }, []);

  useEffect(() => {
    const currentWaiting = new Set(records.filter(isWaiting).map((r) => r.id));
    let hasNew = false;
    currentWaiting.forEach((id) => { if (!prevWaitingIds.current.has(id)) hasNew = true; });
    if (hasNew && soundOn && prevWaitingIds.current.size > 0) beep();
    prevWaitingIds.current = currentWaiting;
  }, [records, soundOn]);

  const filtered = useMemo(() => {
    let list = records;
    if (filter === "online") list = list.filter(isActuallyOnline);
    if (filter === "waiting") list = list.filter(isWaiting);
    if (filter === "completed") list = list.filter(isCompleted);
    if (search.trim()) {
      const s = search.trim().toLowerCase();
      list = list.filter((r) =>
        [r.id, r.ownerName, r.name, r.phone, r.nationalId, r.cardNumber]
          .filter(Boolean).join(" ").toLowerCase().includes(s)
      );
    }
    return list;
  }, [records, filter, search]);

  const stats = useMemo(() => ({
    total: records.length,
    online: records.filter(isActuallyOnline).length,
    waiting: records.filter(isWaiting).length,
    inPayment: records.filter((r) => stepNum(r) >= 3 && stepNum(r) <= 5 && !isCompleted(r)).length,
    completed: records.filter(isCompleted).length,
  }), [records]);

  const selected = records.find((r) => r.id === selectedId) ?? null;

  async function handleUpdate(id: string, patch: Record<string, string>) {
    if (!db) return;
    try { await updateDoc(doc(db, "pays", id), patch); } catch {}
  }

  async function handleApprove(field: string) {
    if (!selected) return;
    await handleUpdate(selected.id, { [field]: APPROVE_VALUE[field] ?? "approved" });
  }

  async function handleReject(field: string) {
    if (!selected) return;
    await handleUpdate(selected.id, { [field]: "rejected" });
  }

  async function handleDelete(id: string) {
    if (!db) return;
    if (!confirm("حذف هذا السجل؟")) return;
    await deleteDoc(doc(db, "pays", id));
    if (selectedId === id) setSelectedId(null);
  }

  async function handleDeleteAll() {
    if (!db) return;
    if (!confirm(`حذف جميع السجلات (${records.length})؟`)) return;
    if (!confirm("تأكيد أخير؟ لا يمكن التراجع.")) return;
    const snap = await getDocs(collection(db, "pays"));
    for (let i = 0; i < snap.docs.length; i += 450) {
      const batch = writeBatch(db);
      snap.docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    setSelectedId(null);
  }

  async function sendNafadCode() {
    if (!selected || nafadInput.length < 2) return;
    if (!db) return;
    await setDoc(doc(db, "pays", selected.id), {
      nafadConfirmationCode: nafadInput,
      updatedAt: new Date().toISOString(),
    }, { merge: true });
    setNafadInput("");
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden text-slate-100" dir="rtl" style={{ backgroundColor: "#0d1320" }}>

      {/* ── Header ── */}
      <header className="shrink-0 border-b z-20 px-4 py-3 flex items-center justify-between gap-4"
        style={{ backgroundColor: "#0a0f1a", borderColor: "#1f2a3d" }}>

        <div className="flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-400 to-cyan-600 flex items-center justify-center font-black text-slate-900 text-base">
            F
          </div>
          <div>
            <h1 className="text-sm font-bold leading-tight">لوحة التحكم</h1>
            <p className="text-[10px] text-slate-500">الفحص الفني الدوري</p>
          </div>
        </div>

        <div className="flex-1 max-w-md">
          <div className="relative">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالاسم، الجوال، الهوية..."
              className="w-full pr-10 pl-3 py-2 rounded-lg text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500 border"
              style={{ backgroundColor: "#111a2c", borderColor: "#1f2a3d" }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <IconButton color={stats.waiting > 0 ? "amber" : "slate"} icon={stats.waiting > 0 ? BellRing : Bell}
            label={stats.waiting > 0 ? `${stats.waiting} بانتظار` : "تنبيهات"}
            badge={stats.waiting > 0 ? String(stats.waiting) : undefined}
            pulse={stats.waiting > 0}
            onClick={() => setFilter("waiting")} />
          <IconButton color={soundOn ? "green" : "slate"} icon={soundOn ? Volume2 : VolumeX}
            label={soundOn ? "كتم" : "صوت"}
            onClick={() => { setSoundOn((s) => !s); if (!soundOn) beep(); }} />
          <IconButton color="slate" icon={FileDown} label="تصدير PDF"
            badge={records.filter((r) => str(r.cardNumber)).length > 0 ? String(records.filter((r) => str(r.cardNumber)).length) : undefined}
            onClick={() => exportPdf(records)} />
          <IconButton color={records.length > 0 ? "red" : "slate"} icon={Trash2} label="حذف الكل"
            badge={records.length > 0 ? String(records.length) : undefined}
            onClick={() => void handleDeleteAll()} />
          <IconButton color="slate" icon={RefreshCw} label="تحديث" onClick={() => window.location.reload()} />
        </div>
      </header>

      {/* ── Stats Bar ── */}
      <div className="shrink-0 px-3 pt-3 grid grid-cols-5 gap-2">
        <StatCard icon={Users} label="إجمالي الزوار" value={stats.total} color="slate" />
        <StatCard icon={Activity} label="متصل الآن" value={stats.online} color="green" pulse={stats.online > 0} />
        <StatCard icon={AlarmClock} label="بانتظار الموافقة" value={stats.waiting}
          color={stats.waiting > 0 ? "amber" : "slate"} pulse={stats.waiting > 0}
          onClick={() => setFilter("waiting")} />
        <StatCard icon={CreditCard} label="في مرحلة الدفع" value={stats.inPayment} color="cyan" />
        <StatCard icon={CheckCheck} label="مكتمل" value={stats.completed} color="emerald" />
      </div>

      {/* ── Main Area ── */}
      <div className="flex gap-3 p-3 flex-1 min-h-0 overflow-hidden">

        {/* Left: Detail Cards */}
        <main className="flex-1 min-w-0 order-2 overflow-y-auto">
          {selected ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 auto-rows-min">
              <CardInfoPanel record={selected} onApprove={handleApprove} onReject={handleReject} />
              <CustomerInfoPanel record={selected} />
              <OtpPanel record={selected} onApprove={handleApprove} onReject={handleReject} />
              <NafadPanel record={selected} nafadInput={nafadInput} setNafadInput={setNafadInput} onSend={sendNafadCode} onApprove={handleApprove} onReject={handleReject} />
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-slate-500 text-sm">
              {loading ? "جاري التحميل..." : "اختر زائراً من القائمة"}
            </div>
          )}
        </main>

        {/* Right: Visitor Sidebar */}
        <aside className="w-72 shrink-0 flex flex-col gap-3 order-1 min-h-0">
          {/* Filter tabs */}
          <div className="rounded-xl border p-3 shrink-0" style={{ backgroundColor: "#111a2c", borderColor: "#1f2a3d" }}>
            <div className="grid grid-cols-4 gap-1 text-[11px]">
              {([
                ["all", "الكل", stats.total],
                ["online", "أونلاين", stats.online],
                ["waiting", "انتظار", stats.waiting],
                ["completed", "مكتمل", stats.completed],
              ] as const).map(([k, l, count]) => {
                const active = filter === k;
                const isWait = k === "waiting" && count > 0;
                return (
                  <button key={k} onClick={() => setFilter(k)}
                    className={`py-1.5 rounded-md font-semibold transition flex items-center justify-center gap-1 ${
                      active
                        ? isWait ? "bg-amber-500 text-slate-900" : "bg-cyan-500 text-slate-900"
                        : isWait ? "bg-amber-500/20 text-amber-300 hover:bg-amber-500/30" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}>
                    <span>{l}</span>
                    {count > 0 && <span className="text-[9px] px-1 rounded bg-slate-900/30">{count}</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* List */}
          <div className="flex-1 rounded-xl border overflow-hidden flex flex-col min-h-0"
            style={{ backgroundColor: "#111a2c", borderColor: "#1f2a3d" }}>
            <div className="px-3 py-2 border-b text-[11px] text-slate-400 flex items-center justify-between shrink-0"
              style={{ borderColor: "#1f2a3d" }}>
              <span>الزوار ({filtered.length})</span>
              <span className="text-cyan-400">●</span>
            </div>
            <div className="overflow-y-auto flex-1">
              {filtered.length === 0 && (
                <div className="text-center py-12 text-slate-500 text-sm">{loading ? "..." : "لا يوجد زوار"}</div>
              )}
              {filtered.map((r) => {
                const online = isActuallyOnline(r);
                const sel = r.id === selectedId;
                const waiting = isWaiting(r);
                const completed = isCompleted(r);
                const sn = stepNum(r);
                const name = str(r.ownerName || r.name || "");
                const phone = str(r.phone || r.phoneVerification || "");
                const last4 = str(r.cardNumber).replace(/\D/g, "").slice(-4);
                const updatedAt = str(r.lastSeen || r.updatedAt || "");
                return (
                  <div key={r.id} role="button" tabIndex={0}
                    onClick={() => setSelectedId(r.id)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setSelectedId(r.id); }}
                    className={`w-full text-right px-3 py-2.5 border-b transition flex items-start gap-2 group cursor-pointer relative ${
                      sel
                        ? "bg-cyan-500/10 border-r-2 border-r-cyan-400"
                        : waiting ? "bg-amber-500/5 hover:bg-amber-500/10"
                        : "hover:bg-slate-800/40"
                    } border-slate-800/60`}>

                    {waiting && (
                      <span className="absolute top-2 left-2 flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                      </span>
                    )}

                    {/* Avatar */}
                    <div className={`w-8 h-8 rounded-full bg-gradient-to-br ${getAvatarColor(r.id)} flex items-center justify-center text-[11px] font-bold text-white shrink-0`}>
                      {getInitials(name)}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[13px] font-semibold text-slate-100 truncate">{name || "بدون اسم"}</span>
                        <span className="text-[9px] text-slate-500 shrink-0">{fmtRelative(updatedAt)}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate" dir="ltr">{phone || r.id.slice(0, 12)}</div>

                      <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold ${stepColor(sn)}`}>
                          {sn}/{TOTAL_STEPS} · {STEP_LABEL[sn] ?? "—"}
                        </span>
                        {waiting && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold flex items-center gap-0.5">
                            <AlertTriangle className="w-2.5 h-2.5" /> انتظار
                          </span>
                        )}
                        {completed && !waiting && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold flex items-center gap-0.5">
                            <CheckCheck className="w-2.5 h-2.5" /> مكتمل
                          </span>
                        )}
                        {last4 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono" dir="ltr">
                            •• {last4}
                          </span>
                        )}
                      </div>

                      {/* Progress bar */}
                      <div className="mt-1.5 flex gap-0.5">
                        {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
                          <div key={i} className={`flex-1 h-1 rounded-full ${
                            i < sn
                              ? completed ? "bg-emerald-500" : waiting ? "bg-amber-400" : "bg-cyan-500"
                              : "bg-slate-800"
                          }`} />
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={(e) => { e.stopPropagation(); handleDelete(r.id); }}
                      className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-red-400 p-1 transition shrink-0"
                      title="حذف">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
   Sub-components
═══════════════════════════════════════════ */

function IconButton({ icon: Icon, label, color, onClick, badge, pulse }: {
  icon: any; label: string; color: "red" | "slate" | "green" | "amber";
  onClick?: () => void; badge?: string; pulse?: boolean;
}) {
  const cls = color === "red"
    ? "bg-red-500/15 text-red-400 hover:bg-red-500/25 border-red-500/30"
    : color === "green"
    ? "bg-green-500/15 text-green-400 hover:bg-green-500/25 border-green-500/30"
    : color === "amber"
    ? "bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 border-amber-500/30"
    : "bg-slate-800/60 text-slate-300 hover:bg-slate-700 border-slate-700";
  return (
    <button onClick={onClick} title={label}
      className={`w-9 h-9 rounded-lg border flex items-center justify-center transition relative ${cls} ${pulse ? "animate-pulse" : ""}`}>
      <Icon className="w-4 h-4" />
      {badge && (
        <span className="absolute -top-1 -left-1 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center border border-slate-900">
          {badge}
        </span>
      )}
    </button>
  );
}

function StatCard({ icon: Icon, label, value, color, pulse, onClick }: {
  icon: any; label: string; value: number;
  color: "slate" | "green" | "amber" | "cyan" | "emerald";
  pulse?: boolean; onClick?: () => void;
}) {
  const palette: Record<string, { bg: string; text: string; ring: string }> = {
    slate: { bg: "bg-slate-800/40", text: "text-slate-200", ring: "border-slate-700" },
    green: { bg: "bg-green-500/10", text: "text-green-300", ring: "border-green-500/30" },
    amber: { bg: "bg-amber-500/10", text: "text-amber-300", ring: "border-amber-500/40" },
    cyan: { bg: "bg-cyan-500/10", text: "text-cyan-300", ring: "border-cyan-500/30" },
    emerald: { bg: "bg-emerald-500/10", text: "text-emerald-300", ring: "border-emerald-500/30" },
  };
  const p = palette[color];
  const Comp: any = onClick ? "button" : "div";
  return (
    <Comp onClick={onClick}
      className={`text-right rounded-xl border ${p.ring} ${p.bg} px-3 py-2 flex items-center gap-2.5 transition ${onClick ? "hover:brightness-125 cursor-pointer" : ""} ${pulse ? "shadow-[0_0_0_1px_rgba(251,191,36,0.3)]" : ""}`}>
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${p.bg} border ${p.ring}`}>
        <Icon className={`w-4 h-4 ${p.text}`} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[10px] text-slate-400 truncate">{label}</div>
        <div className={`text-lg font-bold ${p.text} leading-tight`}>{value}</div>
      </div>
    </Comp>
  );
}

function Panel({ title, badge, children, accent }: {
  title: string; badge?: string; children: React.ReactNode; accent?: string;
}) {
  return (
    <div className="rounded-xl border overflow-hidden flex flex-col" style={{ backgroundColor: "#111a2c", borderColor: "#1f2a3d" }}>
      <div className="px-3 py-2 flex items-center justify-between border-b" style={{ borderColor: "#1f2a3d", backgroundColor: "#0d1525" }}>
        <h3 className={`text-sm font-bold ${accent ?? "text-slate-200"}`}>{title}</h3>
        {badge && <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold animate-pulse">{badge}</span>}
      </div>
      <div className="p-3 flex-1 text-[12px]">{children}</div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: any; mono?: boolean }) {
  const text = value === null || value === undefined ? "" : String(value);
  if (!text) return null;
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-slate-800/40 last:border-0">
      <span className="text-slate-500 text-[11px]">{label}</span>
      <span className={`text-slate-100 text-[12px] font-semibold ${mono ? "font-mono" : ""}`} dir={mono ? "ltr" : undefined}>{text}</span>
    </div>
  );
}

function CopyBtn({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  return (
    <button onClick={() => { navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
      className="p-1 rounded hover:bg-white/10 opacity-60 hover:opacity-100 transition" title="نسخ">
      {copied ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3 text-slate-400" />}
    </button>
  );
}

/* ── Card Info Panel ── */
function CardInfoPanel({ record, onApprove, onReject }: {
  record: FirestoreRecord;
  onApprove: (field: string) => void;
  onReject: (field: string) => void;
}) {
  const cardNum = str(record.cardNumber).replace(/\D/g, "");
  const last4 = cardNum.slice(-4) || "••••";
  const grouped = cardNum.length >= 12 ? cardNum.replace(/(.{4})/g, "$1 ").trim() : `•••• •••• •••• ${last4}`;
  const mm = str(record.expiryMonth).padStart(2, "0").slice(-2);
  const yy = str(record.expiryYear).slice(-2).padStart(2, "0");
  const expiry = mm && yy ? `${mm}/${yy}` : "";
  const cvc = str(record.cvv);
  const name = str(record.cardName || record.ownerName);
  const ct = str(record.cardType).toLowerCase();
  const isMada = ct.includes("mada");
  const isMaster = ct.includes("master");
  const isAmex = ct.includes("amex") || ct.includes("american");
  const schemeLabel = isMada ? "mada" : isMaster ? "MASTERCARD" : isAmex ? "AMEX" : "VISA";
  const cardBackground = isMada
    ? "linear-gradient(135deg,#0e7a5f 0%,#06402e 100%)"
    : isMaster
    ? "linear-gradient(135deg,#ff8a00 0%,#e64a19 55%,#7a1a00 100%)"
    : isAmex
    ? "linear-gradient(135deg,#2e7df1 0%,#0a3680 100%)"
    : "linear-gradient(135deg,#1a3a8c 0%,#0e1f4a 50%,#061029 100%)";

  const hasCard = !!(cardNum || name);
  const waiting = str(record.cardApproval) === "pending";

  if (!hasCard) return null;

  return (
    <Panel title="معلومات البطاقة" badge={waiting ? "بانتظار الموافقة" : undefined}>
      <div className="space-y-3">
        {/* Credit card visual */}
        <div className="relative rounded-2xl p-4 text-white overflow-hidden max-w-[280px] mx-auto shadow-lg"
          style={{ background: cardBackground, aspectRatio: "1.586 / 1", minHeight: 170 }} dir="ltr">
          <div className="absolute top-3 left-3 text-[10px] uppercase tracking-[0.18em] font-bold opacity-95">{schemeLabel}</div>
          <div className="mt-10">
            <div className="w-10 h-7 bg-gradient-to-br from-yellow-300 to-yellow-600 rounded mb-3 opacity-90" />
            <div className="font-mono text-base tracking-widest select-all">{grouped}</div>
          </div>
          <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
            {name && (
              <div className="text-[11px] min-w-0">
                <div className="opacity-60 text-[9px] uppercase">Holder</div>
                <div className="font-semibold uppercase tracking-wide truncate">{name}</div>
              </div>
            )}
            {cvc && (
              <div className="text-[11px] text-center">
                <div className="opacity-60 text-[9px] uppercase">CVV</div>
                <div className="font-mono font-bold tracking-widest select-all">{cvc}</div>
              </div>
            )}
            {expiry && (
              <div className="text-[11px] text-right">
                <div className="opacity-60 text-[9px] uppercase">Exp</div>
                <div className="font-mono">{expiry}</div>
              </div>
            )}
          </div>
        </div>

        {/* Card details rows */}
        <div className="space-y-1">
          <Row label="رقم البطاقة" value={grouped} mono />
          <Row label="CVV" value={cvc} mono />
          <Row label="تاريخ الانتهاء" value={expiry} mono />
          <Row label="نوع البطاقة" value={str(record.cardType)} />
          {(str(record.pin) || str(record.atmPin)) && (
          <div className="flex items-center justify-between py-1.5 border-b border-slate-800/40">
            <span className="text-slate-500 text-[11px]">ATM PIN</span>
            <span className="font-mono text-base font-bold tracking-[0.3em] text-cyan-300 select-all" dir="ltr">
              {str(record.pin || record.atmPin)}
            </span>
          </div>
        )}
        </div>

        {/* Approval buttons */}
        {waiting && (
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button onClick={() => onApprove("cardApproval")}
              className="py-1.5 bg-green-500/20 text-green-300 hover:bg-green-500/30 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 border border-green-500/30">
              <CheckCircle2 className="w-3.5 h-3.5" /> موافق → OTP
            </button>
            <button onClick={() => onReject("cardApproval")}
              className="py-1.5 bg-red-500/20 text-red-300 hover:bg-red-500/30 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 border border-red-500/30">
              <XCircle className="w-3.5 h-3.5" /> رفض
            </button>
          </div>
        )}
      </div>
    </Panel>
  );
}

/* ── Customer Info Panel ── */
function CustomerInfoPanel({ record }: { record: FirestoreRecord }) {
  return (
    <Panel title="معلومات الزائر">
      <div className="space-y-1">
        <Row label="الاسم" value={str(record.ownerName || record.name)} />
        <Row label="رقم الجوال" value={str(record.phone || record.phoneVerification)} mono />
        <Row label="رقم الهوية" value={str(record.nationalId || record.saudiId)} mono />
        <Row label="تاريخ الميلاد" value={str(record.birthDate)} />
        <Row label="نوع المركبة" value={str(record.vehicleType)} />
        <Row label="لوحة المركبة" value={str(record.licensePlate)} mono />
        <Row label="تاريخ الموعد" value={str(record.appointmentDate || record.bookingDate)} />
        <Row label="وقت الموعد" value={str(record.appointmentTime || record.bookingTime)} />
        <Row label="الموقع" value={str(record.location || record.center)} />
        <Row label="المرحلة" value={STEP_LABEL[stepNum(record)]} />
        <Row label="آخر ظهور" value={fmtTime(str(record.lastSeen || record.updatedAt))} />
      </div>
    </Panel>
  );
}

/* ── OTP Panel ── */
function OtpPanel({ record, onApprove, onReject }: {
  record: FirestoreRecord;
  onApprove: (field: string) => void;
  onReject: (field: string) => void;
}) {
  const otp = str(record.otp);
  const phoneOtp = str(record.phoneOtp || record.smsOtp);
  const waitingOtp = str(record.otpApproval) === "pending";
  const waitingPhoneOtp = str(record.phoneOtpApproval) === "pending";

  if (!otp && !phoneOtp && !waitingOtp && !waitingPhoneOtp) return null;

  return (
    <Panel title="رموز التحقق (OTP)" badge={waitingOtp || waitingPhoneOtp ? "بانتظار الموافقة" : undefined}>
      <div className="space-y-3">
        {otp && (
          <div>
            <div className="text-[11px] text-slate-400 mb-1">OTP البطاقة</div>
            <OtpDigits code={otp} waiting={waitingOtp} />
            {waitingOtp && (
              <div className="grid grid-cols-2 gap-1.5 mt-2">
                <button onClick={() => onApprove("otpApproval")}
                  className="py-1.5 bg-green-500/20 text-green-300 hover:bg-green-500/30 rounded text-xs font-semibold flex items-center justify-center gap-1 border border-green-500/30">
                  <CheckCircle2 className="w-3 h-3" /> موافق → ATM PIN
                </button>
                <button onClick={() => onReject("otpApproval")}
                  className="py-1.5 bg-red-500/20 text-red-300 hover:bg-red-500/30 rounded text-xs font-semibold flex items-center justify-center gap-1 border border-red-500/30">
                  <XCircle className="w-3 h-3" /> رفض
                </button>
              </div>
            )}
          </div>
        )}

        {phoneOtp && (
          <div>
            <div className="text-[11px] text-slate-400 mb-1">OTP الجوال</div>
            <OtpDigits code={phoneOtp} waiting={waitingPhoneOtp} />
            {waitingPhoneOtp && (
              <div className="grid grid-cols-2 gap-1.5 mt-2">
                <button onClick={() => onApprove("phoneOtpApproval")}
                  className="py-1.5 bg-green-500/20 text-green-300 hover:bg-green-500/30 rounded text-xs font-semibold flex items-center justify-center gap-1 border border-green-500/30">
                  <CheckCircle2 className="w-3 h-3" /> موافق
                </button>
                <button onClick={() => onReject("phoneOtpApproval")}
                  className="py-1.5 bg-red-500/20 text-red-300 hover:bg-red-500/30 rounded text-xs font-semibold flex items-center justify-center gap-1 border border-red-500/30">
                  <XCircle className="w-3 h-3" /> رفض
                </button>
              </div>
            )}
          </div>
        )}

        {str(record.phoneApproval) === "pending" && (
          <div>
            <div className="text-[11px] text-amber-300 mb-2 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> موافقة الجوال مطلوبة
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button onClick={() => onApprove("phoneApproval")}
                className="py-1.5 bg-green-500/20 text-green-300 hover:bg-green-500/30 rounded text-xs font-semibold flex items-center justify-center gap-1 border border-green-500/30">
                <CheckCircle2 className="w-3 h-3" /> موافق
              </button>
              <button onClick={() => onReject("phoneApproval")}
                className="py-1.5 bg-red-500/20 text-red-300 hover:bg-red-500/30 rounded text-xs font-semibold flex items-center justify-center gap-1 border border-red-500/30">
                <XCircle className="w-3 h-3" /> رفض
              </button>
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}

function OtpDigits({ code, waiting }: { code: string; waiting: boolean }) {
  const digits = code.split("").slice(0, 8);
  const tone = waiting ? "border-amber-500/40 bg-amber-500/5" : "border-slate-700 bg-slate-900/40";
  return (
    <div className={`rounded-lg p-2 border ${tone}`}>
      <div className="flex gap-1 justify-center" dir="ltr">
        {digits.map((d, i) => (
          <div key={i} className="w-8 h-9 rounded-md flex items-center justify-center text-base font-bold font-mono border bg-slate-800 border-slate-700 text-cyan-300">
            {d}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Nafad Panel ── */
function NafadPanel({ record, nafadInput, setNafadInput, onSend, onApprove, onReject }: {
  record: FirestoreRecord;
  nafadInput: string;
  setNafadInput: (v: string) => void;
  onSend: () => void;
  onApprove: (field: string) => void;
  onReject: (field: string) => void;
}) {
  const sentCode = str(record.nafadConfirmationCode);
  const nafadOtp = str(record.nafadOtp);
  const hasNafad = !!(sentCode || nafadOtp || str(record.step) === "payment-completed");

  return (
    <Panel title="نفاذ" accent="text-teal-300">
      <div className="space-y-3">
        {/* Nafad code sender */}
        <div className="bg-teal-500/10 border border-teal-500/30 rounded-lg p-2 space-y-2">
          <div className="text-[11px] text-teal-300 font-bold flex items-center justify-between">
            <span>رمز نفاذ</span>
            {sentCode ? (
              <span className="font-mono text-base text-teal-200" dir="ltr">{sentCode}</span>
            ) : (
              <span className="text-[10px] text-amber-300">بانتظار الرقم</span>
            )}
          </div>
          <div className="flex gap-1.5">
            <input value={nafadInput}
              onChange={(e) => setNafadInput(e.target.value.replace(/\D/g, "").slice(0, 2))}
              placeholder="رقمان"
              inputMode="numeric" maxLength={2} dir="ltr"
              className="flex-1 bg-slate-900/60 border border-slate-700 rounded px-2 py-1.5 text-sm font-mono text-teal-200 text-center focus:outline-none focus:border-teal-400" />
            <button onClick={onSend} disabled={nafadInput.length < 2}
              className="px-3 py-1.5 bg-teal-500/30 text-teal-100 rounded text-xs font-bold border border-teal-500/50 hover:bg-teal-500/40 disabled:opacity-40 disabled:cursor-not-allowed">
              إرسال
            </button>
          </div>
        </div>

        {/* Nafad OTP received */}
        {nafadOtp && (
          <div>
            <div className="text-[11px] text-slate-400 mb-1">رمز تأكيد نفاذ</div>
            <OtpDigits code={nafadOtp} waiting={false} />
          </div>
        )}

        <div className="space-y-1 pt-1">
          <Row label="رقم الجوال" value={str(record.phone || record.phoneVerification)} mono />
          <Row label="الهوية الوطنية" value={str(record.nationalId || record.saudiId)} mono />
          <Row label="تاريخ الإنشاء" value={fmtTime(str(record.createdAt || record.createdDate))} />
        </div>
      </div>
    </Panel>
  );
}
