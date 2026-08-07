import { useEffect, useState } from "react";
import { MessageSquare, Trash2, Reply } from "lucide-react";
import toast from "react-hot-toast";
import { getDiscussions, postDiscussion, deleteDiscussion } from "../../api/discussion";
import { useAuth } from "../../context/AuthContext";

function timeAgo(iso) {
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function Comment({ comment, replies, currentUserId, isAdmin, onReply, onDelete }) {
  const [replying, setReplying] = useState(false);
  const [replyBody, setReplyBody] = useState("");
  const canDelete = currentUserId === comment.user?._id || isAdmin;

  const submitReply = async () => {
    if (!replyBody.trim()) return;
    await onReply(comment._id, replyBody);
    setReplyBody("");
    setReplying(false);
  };

  return (
    <div className="rounded-xl border border-white/5 bg-[#1E1E1E] p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#A3FF12]/10 text-[10px] font-bold text-[#A3FF12]">
            {(comment.user?.username || "?").slice(0, 2).toUpperCase()}
          </div>
          <span className="text-sm font-semibold text-white">{comment.user?.username || "Deleted user"}</span>
          <span className="text-xs text-gray-500">{timeAgo(comment.createdAt)}</span>
        </div>
        {canDelete && (
          <button
            onClick={() => onDelete(comment._id)}
            aria-label="Delete comment"
            className="text-gray-500 transition hover:text-red-400"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>

      <p className="mt-2 whitespace-pre-wrap text-sm text-gray-300">{comment.body}</p>

      <button
        onClick={() => setReplying((r) => !r)}
        className="mt-2 flex items-center gap-1 text-xs font-semibold text-gray-500 transition hover:text-[#A3FF12]"
      >
        <Reply size={12} /> Reply
      </button>

      {replying && (
        <div className="mt-3 flex gap-2">
          <input
            value={replyBody}
            onChange={(e) => setReplyBody(e.target.value)}
            placeholder="Write a reply..."
            className="flex-1 rounded-lg border border-white/10 bg-[#141414] px-3 py-2 text-sm text-white outline-none focus:border-[#A3FF12]"
          />
          <button
            onClick={submitReply}
            className="rounded-lg bg-[#A3FF12] px-3 py-2 text-xs font-bold text-black"
          >
            Post
          </button>
        </div>
      )}

      {replies.length > 0 && (
        <div className="mt-4 space-y-3 border-l border-white/5 pl-4">
          {replies.map((reply) => (
            <div key={reply._id} className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-white">{reply.user?.username || "Deleted user"}</span>
                  <span className="text-[10px] text-gray-500">{timeAgo(reply.createdAt)}</span>
                </div>
                <p className="mt-1 text-xs text-gray-400">{reply.body}</p>
              </div>
              {(currentUserId === reply.user?._id || isAdmin) && (
                <button
                  onClick={() => onDelete(reply._id)}
                  aria-label="Delete reply"
                  className="shrink-0 text-gray-600 transition hover:text-red-400"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DiscussionTab({ problemId }) {
  const { user, isAuthenticated } = useAuth();
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newBody, setNewBody] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const res = await getDiscussions(problemId);
      setComments(res.data || []);
    } catch (err) {
      toast.error("Couldn't load discussion.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (problemId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problemId]);

  const handlePost = async () => {
    if (!newBody.trim()) return;
    try {
      await postDiscussion({ problem: problemId, body: newBody });
      setNewBody("");
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't post comment.");
    }
  };

  const handleReply = async (parentId, body) => {
    try {
      await postDiscussion({ problem: problemId, body, parent: parentId });
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't post reply.");
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteDiscussion(id);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't delete comment.");
    }
  };

  const topLevel = comments.filter((c) => !c.parent);
  const repliesFor = (id) => comments.filter((c) => c.parent === id);

  return (
    <div className="space-y-4">
      {isAuthenticated ? (
        <div className="flex gap-2">
          <input
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handlePost()}
            placeholder="Ask a question or share an approach..."
            className="flex-1 rounded-xl border border-white/10 bg-[#1E1E1E] px-4 py-3 text-sm text-white outline-none focus:border-[#A3FF12]"
          />
          <button
            onClick={handlePost}
            className="rounded-xl bg-[#A3FF12] px-5 py-3 text-sm font-bold text-black transition hover:brightness-110"
          >
            Post
          </button>
        </div>
      ) : (
        <p className="text-sm text-gray-500">Log in to join the discussion.</p>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">Loading discussion...</p>
      ) : topLevel.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-center">
          <MessageSquare size={20} className="text-gray-700" />
          <p className="text-xs text-gray-600">No comments yet — be the first to ask something.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {topLevel.map((comment) => (
            <Comment
              key={comment._id}
              comment={comment}
              replies={repliesFor(comment._id)}
              currentUserId={user?.id || user?._id}
              isAdmin={user?.role === "admin"}
              onReply={handleReply}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default DiscussionTab;
