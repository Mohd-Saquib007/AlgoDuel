import { useEffect, useContext, useState } from "react";
import api from "../../api/axios";
import ExecutionContext from "../../context/ExecutionContext";
import { useAuth } from "../../context/AuthContext";
import Editor from "@monaco-editor/react";

function CodeEditor({ problemSlug, isBattleMode, problemData: passedProblemData }) {
  // 🟢 CRITICAL FIX: Extract context object reference defensively to prevent blank reference page crashes
  const context = useContext(ExecutionContext);
  const { isAuthenticated } = useAuth();

  const language = context?.language || "cpp";
  const setLanguage = context?.setLanguage || (() => {});
  const code = context?.code || "";
  const setCode = context?.setCode || (() => {});

  const [problemData, setProblemData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [editorCache, setEditorCache] = useState({});

  useEffect(() => {
    // A previous run of this effect (for a DIFFERENT problemSlug/language)
    // can still be awaiting a response when the user navigates again —
    // without this guard, whichever fetch resolves last wins and can
    // overwrite the correct editor content with a stale problem's code.
    let cancelled = false;

    const syncProblemAndCode = async () => {
      let activeData = null;
      if (isBattleMode && passedProblemData) {
        activeData = passedProblemData;
        if (!cancelled) setProblemData(passedProblemData);
      } else {
        if (!problemSlug) return;
        try {
          if (!cancelled) setIsLoading(true);
          const probRes = await api.get(`/problems/${problemSlug}`);
          if (cancelled) return;
          activeData = probRes.data?.data || probRes.data;
          setProblemData(activeData);
        } catch (err) {
          console.error("Critical error fetching single-player specifications:", err);
          if (!cancelled) {
            setCode(`// Couldn't load this problem — try refreshing.\n`);
            setIsLoading(false);
          }
          return;
        }
      }

      const currentSlug = isBattleMode ? activeData?.slug : problemSlug;
      const cacheKey = `${currentSlug}:${language}`;
      if (editorCache[cacheKey]) {
        if (!cancelled) {
          setCode(editorCache[cacheKey]);
          setIsLoading(false);
        }
        return;
      }

      if (!isBattleMode && isAuthenticated && currentSlug) {
        try {
          const subRes = await api.get("/submissions/user/me");
          if (cancelled) return;
          const submissions = subRes.data?.data || subRes.data || [];
          const passedRecord = submissions.find(
            (sub) =>
              (sub.problem?.slug === currentSlug || sub.problem?._id === activeData?._id) &&
              sub.verdict === "Accepted" &&
              sub.language === language
          );

          if (passedRecord && passedRecord.sourceCode) {
            setCode(passedRecord.sourceCode);
            setIsLoading(false);
            return;
          }
        } catch (subErr) {
          if (cancelled) return;
          console.warn("Could not parse user history logs, running clean fallback configurations.", subErr);
        }
      }

      if (cancelled) return;

      const matchingTemplate = activeData?.starterCode?.find((item) => item.language === language);
      if (matchingTemplate && matchingTemplate.code) {
        setCode(matchingTemplate.code);
      } else {
        setCode(`// Write your solution class for ${activeData?.title || "this problem"} here\n`);
      }
      setIsLoading(false);
    };

    syncProblemAndCode();

    return () => {
      cancelled = true;
    };
  }, [problemSlug, isBattleMode, passedProblemData, language, isAuthenticated]);

  const handleLanguageChange = (e) => {
    const selectedLanguage = e.target.value;
    const currentSlug = isBattleMode ? problemData?.slug : problemSlug;
    const currentCacheKey = `${currentSlug}:${language}`;
    setEditorCache((prev) => ({ ...prev, [currentCacheKey]: code }));
    setLanguage(selectedLanguage);
  };

  const handleEditorChange = (value) => {
    const newCodeValue = value || "";
    setCode(newCodeValue);
    const currentSlug = isBattleMode ? problemData?.slug : problemSlug;
    const cacheKey = `${currentSlug}:${language}`;
    setEditorCache((prev) => ({ ...prev, [cacheKey]: newCodeValue }));
  };

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center bg-[#181818] text-gray-500 font-mono text-sm">
        <div className="animate-pulse tracking-wider">Syncing challenge profile context...</div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-[#181818]">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#252526] px-5 py-3">
        <h3 className="font-semibold text-white tracking-wide text-sm">
          Code Editor &mdash; <span className="text-[#A3FF12] text-xs font-mono">{problemData?.title}</span>
        </h3>

        <select
          value={language}
          onChange={handleLanguageChange}
          className="rounded-lg border border-white/10 bg-[#1E1E1E] px-3 py-2 text-xs font-medium text-gray-200 outline-none cursor-pointer transition hover:border-white/20"
        >
          <option value="cpp">C++</option>
          <option value="java">Java</option>
          <option value="python">Python</option>
          <option value="javascript">JavaScript</option>
        </select>
      </div>

      <div className="flex-1 min-h-0 relative">
        <Editor
          height="100%"
          language={language === "cpp" ? "cpp" : language}
          value={code}
          onChange={handleEditorChange}
          theme="vs-dark"
          options={{
            fontSize: 15,
            minimap: { enabled: false },
            automaticLayout: true,
            scrollBeyondLastLine: false,
            wordWrap: "on",
            tabSize: 4,
            roundedSelection: true,
            padding: { top: 20 },
          }}
        />
      </div>
    </div>
  );
}

export default CodeEditor;