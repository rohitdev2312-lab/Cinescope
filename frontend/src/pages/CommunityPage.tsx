import { useEffect, useState } from "react";
import { Heart, MessageCircle, Send, ShieldAlert } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { communityApi, type CommunityComment, type CommunityPost } from "../services/community";

export default function CommunityPage() {
  const { user } = useAuth();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [body, setBody] = useState("");
  const [spoiler, setSpoiler] = useState(false);
  const [comments, setComments] = useState<Record<string, CommunityComment[]>>({});
  const [commentBodies, setCommentBodies] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const page = await communityApi.listPosts();
      setPosts(page.results);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Community posts could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function createPost(event: React.FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    setError("");
    try {
      const result = await communityApi.createPost({ body: body.trim(), spoiler });
      setPosts((current) => [result.post, ...current]);
      setBody("");
      setSpoiler(false);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not publish your post.");
    }
  }

  async function toggleLike(post: CommunityPost) {
    if (!user) {
      setError("Sign in to like community posts.");
      return;
    }
    try {
      const result = await communityApi.setLike(post.id, !post.likedByMe);
      setPosts((current) => current.map((item) => item.id === post.id
        ? { ...item, likedByMe: result.liked, likesCount: result.count }
        : item));
    } catch (likeError) {
      setError(likeError instanceof Error ? likeError.message : "Could not update this like.");
    }
  }

  async function openComments(postId: string) {
    if (comments[postId]) {
      setComments((current) => ({ ...current, [postId]: [] }));
      return;
    }
    try {
      const result = await communityApi.listComments(postId);
      setComments((current) => ({ ...current, [postId]: result.results }));
    } catch (commentError) {
      setError(commentError instanceof Error ? commentError.message : "Could not load comments.");
    }
  }

  async function addComment(event: React.FormEvent, postId: string) {
    event.preventDefault();
    const text = commentBodies[postId]?.trim();
    if (!text) return;
    try {
      const result = await communityApi.createComment(postId, { body: text, spoiler: false });
      setComments((current) => ({ ...current, [postId]: [...(current[postId] ?? []), result.comment] }));
      setCommentBodies((current) => ({ ...current, [postId]: "" }));
      setPosts((current) => current.map((item) => item.id === postId ? { ...item, commentsCount: item.commentsCount + 1 } : item));
    } catch (commentError) {
      setError(commentError instanceof Error ? commentError.message : "Could not add your comment.");
    }
  }

  async function reportPost(postId: string) {
    if (!user) {
      setError("Sign in to report content.");
      return;
    }
    try {
      await communityApi.report({ targetType: "post", targetId: postId, reason: "other", details: "Reported from Community" });
      setError("Report submitted for moderator review.");
    } catch (reportError) {
      setError(reportError instanceof Error ? reportError.message : "Could not submit report.");
    }
  }

  return (
    <div className="page-width community-page">
      <header className="page-heading community-heading">
        <div><span className="eyebrow">BETTER TOGETHER</span><h1>Community</h1><p>Share a take, start a discussion, and keep the conversation spoiler-safe.</p></div>
      </header>
      {user ? (
        <form className="community-composer" onSubmit={createPost}>
          <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={10000} placeholder="What is on your cine mind?" aria-label="Community post" />
          <div>
            <label><input type="checkbox" checked={spoiler} onChange={(event) => setSpoiler(event.target.checked)} /> Mark spoiler</label>
            <button className="button button-primary" disabled={!body.trim()}><Send size={14} /> Post</button>
          </div>
        </form>
      ) : <div className="community-sign-in">Sign in to post, comment, like, and report content.</div>}
      {error && <p className="community-error" role="alert">{error}</p>}
      {loading ? <p className="community-muted">Loading conversations…</p> : (
        <div className="community-feed">
          {posts.map((post) => (
            <article className="community-post" key={post.id}>
              <header><span className="community-avatar">{post.username.slice(0, 1).toUpperCase()}</span><div><strong>{post.username}</strong><small>{new Date(post.createdAt).toLocaleDateString()}</small></div></header>
              {post.spoiler && <span className="spoiler-label">Possible spoilers</span>}
              <p>{post.body}</p>
              <div className="community-post-actions">
                <button onClick={() => void toggleLike(post)} className={post.likedByMe ? "active" : ""}><Heart size={15} fill={post.likedByMe ? "currentColor" : "none"} /> {post.likesCount}</button>
                <button onClick={() => void openComments(post.id)}><MessageCircle size={15} /> {post.commentsCount}</button>
                <button onClick={() => void reportPost(post.id)} aria-label="Report post"><ShieldAlert size={15} /></button>
              </div>
              {comments[post.id] && (
                <div className="community-comments">
                  {comments[post.id].map((comment) => (
                    <div className="community-comment" key={comment.id}><strong>{comment.username}</strong><p>{comment.body}</p></div>
                  ))}
                  {user && <form onSubmit={(event) => void addComment(event, post.id)}><input value={commentBodies[post.id] ?? ""} onChange={(event) => setCommentBodies((current) => ({ ...current, [post.id]: event.target.value }))} placeholder="Add a comment…" /><button aria-label="Send comment"><Send size={14} /></button></form>}
                </div>
              )}
            </article>
          ))}
          {!posts.length && <p className="community-muted">No published discussions yet.</p>}
        </div>
      )}
    </div>
  );
}
