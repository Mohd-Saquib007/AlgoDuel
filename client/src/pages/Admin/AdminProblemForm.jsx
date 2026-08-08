import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowLeft, Plus, Trash2, X } from "lucide-react";
import { getProblemBySlug, createProblem, updateProblem } from "../../api/problem";
import AdminTestCaseManager from "./AdminTestCaseManager";

const LANGUAGES = ["cpp", "java", "python", "javascript"];
const LANGUAGE_LABEL = { cpp: "C++", java: "Java", python: "Python", javascript: "JavaScript" };
const emptyExample = { input: "", output: "", explanation: "" };
const emptyHarness = { functionName: "", returnType: "", params: [] };

function codeMapToArray(list) {
  return LANGUAGES.map((lang) => ({
    language: lang,
    code: list?.find((s) => s.language === lang)?.code || "",
  }));
}

function AdminProblemForm() {
  const { slug: routeSlug } = useParams();
  const isEditing = !!routeSlug;
  const navigate = useNavigate();

  const [problemId, setProblemId] = useState(null);
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [activeLangTab, setActiveLangTab] = useState("cpp");
  const [useHarness, setUseHarness] = useState(false);

  const [form, setForm] = useState({
    title: "",
    slug: "",
    statement: "",
    difficulty: "Easy",
    tags: [],
    constraints: "",
    examples: [emptyExample],
    starterCode: codeMapToArray(),
    referenceSolutions: codeMapToArray(),
    harnessConfig: emptyHarness,
  });

  useEffect(() => {
    if (!isEditing) return;
    getProblemBySlug(routeSlug)
      .then((res) => {
        const p = res.data;
        setProblemId(p._id);
        setForm({
          title: p.title || "",
          slug: p.slug || "",
          statement: p.statement || "",
          difficulty: p.difficulty || "Easy",
          tags: p.tags || [],
          constraints: p.constraints || "",
          examples: p.examples?.length ? p.examples : [emptyExample],
          starterCode: codeMapToArray(p.starterCode),
          referenceSolutions: codeMapToArray(p.referenceSolutions),
          harnessConfig: p.harnessConfig || emptyHarness,
        });
        setUseHarness(!!p.harnessConfig);
      })
      .catch(() => toast.error("Couldn't load problem."))
      .finally(() => setLoading(false));
  }, [routeSlug, isEditing]);

  const setField = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  const addTag = () => {
    const t = tagInput.trim();
    if (t && !form.tags.includes(t)) setField("tags", [...form.tags, t]);
    setTagInput("");
  };
  const removeTag = (t) => setField("tags", form.tags.filter((x) => x !== t));

  const updateExample = (i, field, value) => {
    const next = [...form.examples];
    next[i] = { ...next[i], [field]: value };
    setField("examples", next);
  };
  const addExample = () => setField("examples", [...form.examples, emptyExample]);
  const removeExample = (i) => setField("examples", form.examples.filter((_, idx) => idx !== i));

  const updateCodeForLang = (listField, lang, code) => {
    setField(listField, form[listField].map((s) => (s.language === lang ? { ...s, code } : s)));
  };

  const updateHarnessField = (field, value) => {
    setField("harnessConfig", { ...form.harnessConfig, [field]: value });
  };
  const updateParam = (i, field, value) => {
    const next = [...form.harnessConfig.params];
    next[i] = { ...next[i], [field]: value };
    updateHarnessField("params", next);
  };
  const addParam = () => updateHarnessField("params", [...form.harnessConfig.params, { name: "", type: "" }]);
  const removeParam = (i) => updateHarnessField("params", form.harnessConfig.params.filter((_, idx) => idx !== i));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.slug.trim() || !form.statement.trim()) {
      toast.error("Title, slug, and statement are required.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title,
        slug: form.slug,
        statement: form.statement,
        difficulty: form.difficulty,
        tags: form.tags,
        constraints: form.constraints,
        examples: form.examples.filter((ex) => ex.input || ex.output),
        starterCode: form.starterCode.filter((s) => s.code.trim()),
        referenceSolutions: form.referenceSolutions.filter((s) => s.code.trim()),
        harnessConfig: useHarness ? form.harnessConfig : null,
      };

      if (isEditing) {
        await updateProblem(problemId, payload);
        toast.success("Problem updated.");
      } else {
        const res = await createProblem(payload);
        toast.success("Problem created — now add its test cases.");
        navigate(`/admin/problems/${res.data.slug}/edit`, { replace: true });
        return;
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save problem.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="animate-pulse text-gray-500">Loading problem...</div>;
  }

  const inputCls = "w-full rounded-lg border border-white/10 bg-[#1E1E1E] p-3 text-sm text-white outline-none focus:border-[#A3FF12]";
  const labelCls = "text-xs font-bold uppercase tracking-wide text-gray-400";

  return (
    <div className="max-w-4xl">
      <Link to="/admin/problems" className="flex items-center gap-2 text-sm text-gray-400 hover:text-white">
        <ArrowLeft size={16} /> Back to Problems
      </Link>

      <h1 className="mt-4 text-3xl font-bold">{isEditing ? `Edit: ${form.title}` : "New Problem"}</h1>

      <form onSubmit={handleSubmit} className="mt-8 space-y-8">
        {/* Basics */}
        <section className="rounded-2xl border border-white/10 bg-[#252526] p-6 space-y-4">
          <h2 className="text-lg font-bold">Basics</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Title</label>
              <input className={`${inputCls} mt-1`} value={form.title} onChange={(e) => setField("title", e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Slug</label>
              <input className={`${inputCls} mt-1`} value={form.slug} onChange={(e) => setField("slug", e.target.value)} placeholder="two-sum" />
            </div>
          </div>

          <div>
            <label className={labelCls}>Statement</label>
            <textarea className={`${inputCls} mt-1`} rows={6} value={form.statement} onChange={(e) => setField("statement", e.target.value)} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Difficulty</label>
              <select className={`${inputCls} mt-1`} value={form.difficulty} onChange={(e) => setField("difficulty", e.target.value)}>
                <option>Easy</option>
                <option>Medium</option>
                <option>Hard</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Tags</label>
              <div className="mt-1 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#1E1E1E] p-2">
                {form.tags.map((t) => (
                  <span key={t} className="flex items-center gap-1 rounded-full bg-[#A3FF12]/10 px-2 py-1 text-xs text-[#A3FF12]">
                    {t}
                    <button type="button" onClick={() => removeTag(t)}><X size={12} /></button>
                  </span>
                ))}
                <input
                  className="flex-1 min-w-[80px] bg-transparent text-sm text-white outline-none"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }}
                  placeholder="Add tag, press Enter"
                />
              </div>
            </div>
          </div>

          <div>
            <label className={labelCls}>Constraints</label>
            <textarea className={`${inputCls} mt-1`} rows={2} value={form.constraints} onChange={(e) => setField("constraints", e.target.value)} />
          </div>
        </section>

        {/* Examples */}
        <section className="rounded-2xl border border-white/10 bg-[#252526] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Examples</h2>
            <button type="button" onClick={addExample} className="flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-bold text-gray-300 hover:bg-white/10">
              <Plus size={14} /> Add Example
            </button>
          </div>
          {form.examples.map((ex, i) => (
            <div key={i} className="rounded-xl border border-white/10 bg-[#1E1E1E] p-4 space-y-3">
              <div className="flex justify-end">
                {form.examples.length > 1 && (
                  <button type="button" onClick={() => removeExample(i)} className="text-red-400 hover:text-red-300">
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <textarea className={inputCls} rows={2} placeholder="Input" value={ex.input} onChange={(e) => updateExample(i, "input", e.target.value)} />
                <textarea className={inputCls} rows={2} placeholder="Output" value={ex.output} onChange={(e) => updateExample(i, "output", e.target.value)} />
              </div>
              <textarea className={inputCls} rows={2} placeholder="Explanation (optional)" value={ex.explanation} onChange={(e) => updateExample(i, "explanation", e.target.value)} />
            </div>
          ))}
        </section>

        {/* Code — starter + reference solutions per language */}
        <section className="rounded-2xl border border-white/10 bg-[#252526] p-6 space-y-4">
          <h2 className="text-lg font-bold">Code</h2>
          <div className="flex gap-2 border-b border-white/10 pb-2">
            {LANGUAGES.map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setActiveLangTab(lang)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  activeLangTab === lang ? "bg-[#A3FF12] text-black" : "bg-white/5 text-gray-400"
                }`}
              >
                {LANGUAGE_LABEL[lang]}
              </button>
            ))}
          </div>
          <div>
            <label className={labelCls}>Starter Code ({LANGUAGE_LABEL[activeLangTab]})</label>
            <textarea
              className={`${inputCls} mt-1 font-mono`}
              rows={6}
              value={form.starterCode.find((s) => s.language === activeLangTab)?.code || ""}
              onChange={(e) => updateCodeForLang("starterCode", activeLangTab, e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>Reference Solution ({LANGUAGE_LABEL[activeLangTab]})</label>
            <textarea
              className={`${inputCls} mt-1 font-mono`}
              rows={8}
              value={form.referenceSolutions.find((s) => s.language === activeLangTab)?.code || ""}
              onChange={(e) => updateCodeForLang("referenceSolutions", activeLangTab, e.target.value)}
            />
          </div>
        </section>

        {/* Harness config */}
        <section className="rounded-2xl border border-white/10 bg-[#252526] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Function Harness</h2>
            <label className="flex items-center gap-2 text-xs font-semibold text-gray-400">
              <input type="checkbox" checked={useHarness} onChange={(e) => setUseHarness(e.target.checked)} />
              Wrap bare Solution-class submissions (no main function)
            </label>
          </div>
          {useHarness && (
            <>
              <p className="text-xs text-gray-500">
                Used to auto-generate a runnable program around a submitted function — must match the signature
                shown in starter code exactly.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>Function Name</label>
                  <input className={`${inputCls} mt-1`} value={form.harnessConfig.functionName} onChange={(e) => updateHarnessField("functionName", e.target.value)} placeholder="twoSum" />
                </div>
                <div>
                  <label className={labelCls}>Return Type</label>
                  <input className={`${inputCls} mt-1`} value={form.harnessConfig.returnType} onChange={(e) => updateHarnessField("returnType", e.target.value)} placeholder="vector<int>" />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <label className={labelCls}>Parameters (in order)</label>
                  <button type="button" onClick={addParam} className="flex items-center gap-1 text-xs font-bold text-[#A3FF12]">
                    <Plus size={13} /> Add Param
                  </button>
                </div>
                <div className="mt-2 space-y-2">
                  {form.harnessConfig.params.map((p, i) => (
                    <div key={i} className="flex gap-2">
                      <input className={inputCls} placeholder="name" value={p.name} onChange={(e) => updateParam(i, "name", e.target.value)} />
                      <input className={inputCls} placeholder="type (e.g. vector<int>)" value={p.type} onChange={(e) => updateParam(i, "type", e.target.value)} />
                      <button type="button" onClick={() => removeParam(i)} className="text-red-400 hover:text-red-300"><Trash2 size={16} /></button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>

        <button
          type="submit"
          disabled={saving}
          className="rounded-2xl bg-[#A3FF12] px-8 py-3 text-sm font-black uppercase tracking-wide text-black transition hover:brightness-110 disabled:opacity-50"
        >
          {saving ? "Saving..." : isEditing ? "Save Changes" : "Create Problem"}
        </button>
      </form>

      {isEditing && (
        <section className="mt-10 rounded-2xl border border-white/10 bg-[#252526] p-6">
          <h2 className="text-lg font-bold">Test Cases</h2>
          <div className="mt-4">
            <AdminTestCaseManager problemSlug={form.slug} />
          </div>
        </section>
      )}
    </div>
  );
}

export default AdminProblemForm;
