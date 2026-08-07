import { useEffect, useState } from "react";
import { getOAuthStatus, oauthUrl } from "../../api/auth";

// Renders nothing until we know a provider is actually configured server-side
// — no dead "Continue with Google" button pointing at a 503.
function OAuthButtons() {
  const [status, setStatus] = useState({ google: false, github: false });

  useEffect(() => {
    let cancelled = false;
    getOAuthStatus()
      .then((data) => {
        if (!cancelled) setStatus({ google: !!data.google, github: !!data.github });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!status.google && !status.github) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-white/10" />
        <span className="text-xs text-gray-500">or continue with</span>
        <div className="h-px flex-1 bg-white/10" />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {status.google && (
          <a
            href={oauthUrl("google")}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#252526] py-3 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/5"
          >
            Google
          </a>
        )}
        {status.github && (
          <a
            href={oauthUrl("github")}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#252526] py-3 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/5"
          >
            GitHub
          </a>
        )}
      </div>
    </div>
  );
}

export default OAuthButtons;
