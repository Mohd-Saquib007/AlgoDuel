import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowLeft } from "lucide-react";
import { getContestById, createContest, updateContest } from "../../api/contest";
import { toDatetimeLocal, fromDatetimeLocal } from "../../utils/datetimeLocal";
import AdminProblemPicker from "./AdminProblemPicker";

function AdminContestForm() {
  const { id } = useParams();
  const isEditing = !!id;
  const navigate = useNavigate();

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    slug: "",
    description: "",
    startTime: "",
    endTime: "",
    problemIds: [],
  });

  useEffect(() => {
    if (!isEditing) return;
    getContestById(id)
      .then((res) => {
        const c = res.data;
        setForm({
          title: c.title || "",
          slug: c.slug || "",
          description: c.description || "",
          startTime: toDatetimeLocal(c.startTime),
          endTime: toDatetimeLocal(c.endTime),
          problemIds: (c.problems || []).map((p) => p.problem?._id || p.problem),
        });
      })
      .catch(() => toast.error("Couldn't load contest."))
      .finally(() => setLoading(false));
  }, [id, isEditing]);

  const setField = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.slug.trim() || !form.startTime || !form.endTime) {
      toast.error("Title, slug, start time, and end time are required.");
      return;
    }
    if (form.problemIds.length === 0) {
      toast.error("Add at least one problem.");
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
        problems: form.problemIds.map((problem, order) => ({ problem, order })),
      };

      if (isEditing) {
        await updateContest(id, payload);
        toast.success("Contest updated.");
      } else {
        await createContest(payload);
        toast.success("Contest created.");
      }
      navigate("/admin/contests");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save contest.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="animate-pulse text-gray-500">Loading contest...</div>;

  const inputCls = "w-full rounded-lg border border-white/10 bg-[#1E1E1E] p-3 text-sm text-white outline-none focus:border-[#A3FF12]";
  const labelCls = "text-xs font-bold uppercase tracking-wide text-gray-400";

  return (
    <div className="max-w-3xl">
      <Link to="/admin/contests" className="flex items-center gap-2 text-sm text-gray-400 hover:text-white">
        <ArrowLeft size={16} /> Back to Contests
      </Link>

      <h1 className="mt-4 text-3xl font-bold">{isEditing ? `Edit: ${form.title}` : "New Contest"}</h1>

      <form onSubmit={handleSubmit} className="mt-8 space-y-6">
        <section className="rounded-2xl border border-white/10 bg-[#252526] p-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Title</label>
              <input className={`${inputCls} mt-1`} value={form.title} onChange={(e) => setField("title", e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Slug</label>
              <input className={`${inputCls} mt-1`} value={form.slug} onChange={(e) => setField("slug", e.target.value)} placeholder="weekly-contest-1" />
            </div>
          </div>

          <div>
            <label className={labelCls}>Description</label>
            <textarea className={`${inputCls} mt-1`} rows={3} value={form.description} onChange={(e) => setField("description", e.target.value)} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Start Time</label>
              <input type="datetime-local" className={`${inputCls} mt-1`} value={form.startTime} onChange={(e) => setField("startTime", e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>End Time</label>
              <input type="datetime-local" className={`${inputCls} mt-1`} value={form.endTime} onChange={(e) => setField("endTime", e.target.value)} />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#252526] p-6 space-y-4">
          <h2 className="text-lg font-bold">Problems (in order)</h2>
          <AdminProblemPicker selectedIds={form.problemIds} onChange={(ids) => setField("problemIds", ids)} orderable />
        </section>

        <button
          type="submit"
          disabled={saving}
          className="rounded-2xl bg-[#A3FF12] px-8 py-3 text-sm font-black uppercase tracking-wide text-black transition hover:brightness-110 disabled:opacity-50"
        >
          {saving ? "Saving..." : isEditing ? "Save Changes" : "Create Contest"}
        </button>
      </form>
    </div>
  );
}

export default AdminContestForm;
