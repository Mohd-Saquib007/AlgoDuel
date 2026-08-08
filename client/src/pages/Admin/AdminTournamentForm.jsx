import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowLeft } from "lucide-react";
import { getTournamentById, createTournament, updateTournament } from "../../api/tournament";
import { toDatetimeLocal, fromDatetimeLocal } from "../../utils/datetimeLocal";
import AdminProblemPicker from "./AdminProblemPicker";

const DEFAULT_SETTINGS = {
  matchDurationSeconds: 300,
  winPoints: 2,
  drawPoints: 1,
  lossPoints: 0,
  streakThreshold: 3,
  streakMultiplier: 2,
};

function AdminTournamentForm() {
  const { id } = useParams();
  const isEditing = !!id;
  const navigate = useNavigate();

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [liveWarning, setLiveWarning] = useState(false);
  const [form, setForm] = useState({
    title: "",
    slug: "",
    description: "",
    startTime: "",
    endTime: "",
    problemIds: [],
    settings: DEFAULT_SETTINGS,
  });

  useEffect(() => {
    if (!isEditing) return;
    getTournamentById(id)
      .then((res) => {
        const t = res.data;
        setForm({
          title: t.title || "",
          slug: t.slug || "",
          description: t.description || "",
          startTime: toDatetimeLocal(t.startTime),
          endTime: toDatetimeLocal(t.endTime),
          problemIds: (t.problemPool || []).map((p) => p._id || p),
          settings: { ...DEFAULT_SETTINGS, ...t.settings },
        });
        setLiveWarning(t.status === "live");
      })
      .catch(() => toast.error("Couldn't load tournament."))
      .finally(() => setLoading(false));
  }, [id, isEditing]);

  const setField = (field, value) => setForm((f) => ({ ...f, [field]: value }));
  const setSetting = (field, value) => setForm((f) => ({ ...f, settings: { ...f.settings, [field]: Number(value) } }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.slug.trim() || !form.startTime || !form.endTime) {
      toast.error("Title, slug, start time, and end time are required.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title,
        slug: form.slug,
        description: form.description,
        startTime: fromDatetimeLocal(form.startTime),
        endTime: fromDatetimeLocal(form.endTime),
        problemPool: form.problemIds,
        settings: form.settings,
      };

      if (isEditing) {
        await updateTournament(id, payload);
        toast.success("Tournament updated.");
      } else {
        await createTournament(payload);
        toast.success("Tournament created.");
      }
      navigate("/admin/tournaments");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save tournament.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="animate-pulse text-gray-500">Loading tournament...</div>;

  const inputCls = "w-full rounded-lg border border-white/10 bg-[#1E1E1E] p-3 text-sm text-white outline-none focus:border-[#A3FF12]";
  const labelCls = "text-xs font-bold uppercase tracking-wide text-gray-400";

  return (
    <div className="max-w-3xl">
      <Link to="/admin/tournaments" className="flex items-center gap-2 text-sm text-gray-400 hover:text-white">
        <ArrowLeft size={16} /> Back to Tournaments
      </Link>

      <h1 className="mt-4 text-3xl font-bold">{isEditing ? `Edit: ${form.title}` : "New Tournament"}</h1>

      {liveWarning && (
        <p className="mt-3 rounded-xl bg-yellow-500/10 px-4 py-3 text-sm text-yellow-400">
          This tournament is currently live. Its start/end time can't be changed while an arena is active — everything else can still be edited.
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-8 space-y-6">
        <section className="rounded-2xl border border-white/10 bg-[#252526] p-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Title</label>
              <input className={`${inputCls} mt-1`} value={form.title} onChange={(e) => setField("title", e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Slug</label>
              <input className={`${inputCls} mt-1`} value={form.slug} onChange={(e) => setField("slug", e.target.value)} placeholder="friday-night-arena" />
            </div>
          </div>

          <div>
            <label className={labelCls}>Description</label>
            <textarea className={`${inputCls} mt-1`} rows={3} value={form.description} onChange={(e) => setField("description", e.target.value)} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Start Time</label>
              <input type="datetime-local" disabled={liveWarning} className={`${inputCls} mt-1 disabled:opacity-50`} value={form.startTime} onChange={(e) => setField("startTime", e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>End Time</label>
              <input type="datetime-local" disabled={liveWarning} className={`${inputCls} mt-1 disabled:opacity-50`} value={form.endTime} onChange={(e) => setField("endTime", e.target.value)} />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#252526] p-6 space-y-4">
          <h2 className="text-lg font-bold">Problem Pool</h2>
          <p className="text-xs text-gray-500">Leave empty to sample from every problem in the database (default arena behavior).</p>
          <AdminProblemPicker selectedIds={form.problemIds} onChange={(ids) => setField("problemIds", ids)} />
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#252526] p-6 space-y-4">
          <h2 className="text-lg font-bold">Match & Scoring Settings</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className={labelCls}>Match Duration (seconds)</label>
              <input type="number" min={30} className={`${inputCls} mt-1`} value={form.settings.matchDurationSeconds} onChange={(e) => setSetting("matchDurationSeconds", e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Win Points</label>
              <input type="number" min={0} className={`${inputCls} mt-1`} value={form.settings.winPoints} onChange={(e) => setSetting("winPoints", e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Draw Points</label>
              <input type="number" min={0} className={`${inputCls} mt-1`} value={form.settings.drawPoints} onChange={(e) => setSetting("drawPoints", e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Loss Points</label>
              <input type="number" min={0} className={`${inputCls} mt-1`} value={form.settings.lossPoints} onChange={(e) => setSetting("lossPoints", e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Streak Threshold</label>
              <input type="number" min={1} className={`${inputCls} mt-1`} value={form.settings.streakThreshold} onChange={(e) => setSetting("streakThreshold", e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Streak Multiplier</label>
              <input type="number" min={1} step="0.1" className={`${inputCls} mt-1`} value={form.settings.streakMultiplier} onChange={(e) => setSetting("streakMultiplier", e.target.value)} />
            </div>
          </div>
          <p className="text-xs text-gray-500">
            From your {form.settings.streakThreshold}-win streak onward, that win's points multiply by {form.settings.streakMultiplier}x.
          </p>
        </section>

        <button
          type="submit"
          disabled={saving}
          className="rounded-2xl bg-[#A3FF12] px-8 py-3 text-sm font-black uppercase tracking-wide text-black transition hover:brightness-110 disabled:opacity-50"
        >
          {saving ? "Saving..." : isEditing ? "Save Changes" : "Create Tournament"}
        </button>
      </form>
    </div>
  );
}

export default AdminTournamentForm;
