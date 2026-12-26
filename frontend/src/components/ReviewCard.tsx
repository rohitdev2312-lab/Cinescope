import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, Check, ChevronDown, ChevronUp, Heart, MessageCircle, Pencil, ShieldCheck, ThumbsUp, Trash2 } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import {
  engagementApi,
  type Review,
  type ReviewComment,
} from "../services/engagement";

type Props = {
  review: Review;
  onUpdate?: (review: Review) => void;
  onDelete?: (reviewId: string) => void;
};

function formatReviewDate(value: string): string {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value));
}

export default function ReviewCard({ review, onUpdate, onDelete }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [liked, setLiked] = useState(review.likedByMe);
  const [likesCount, setLikesCount] = useState(review.likesCount);
  const [helpful, setHelpful] = useState(review.helpfulByMe);
  const [helpfulCount, setHelpfulCount] = useState(review.helpfulCount);
  const [revealed, setRevealed] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [revealedComments, setRevealedComments] = useState<Set<string>>(() => new Set());
  const [commentBody, setCommentBody] = useState("");
  const [commentSpoiler, setCommentSpoiler] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editBody, setEditBody] = useState(review.body);
  const [editSpoiler, setEditSpoiler] = useState(review.spoiler);
  const [busyAction, setBusyAction] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setLiked(review.likedByMe);
    setLikesCount(review.likesCount);
    setHelpful(review.helpfulByMe);
    setHelpfulCount(review.helpfulCount);
    setEditBody(review.body);
    setEditSpoiler(review.spoiler);
  }, [review.id, review.likedByMe, review.likesCount, review.helpfulByMe, review.helpfulCount, review.body, review.spoiler]);

  useEffect(() => {
    if (!commentsOpen) return;
    let active = true;
    setLoadingComments(true);
    engagementApi.listComments(review.id).then((response) => {
      if (active) setComments(response.results);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Comments could not be loaded.");
    }).finally(() => {
      if (active) setLoadingComments(false);
    });
    return () => { active = false; };
  }, [commentsOpen, review.id]);

  async function changeAction(action: "like" | "helpful") {
    if (!user) {
      navigate("/login");
      return;
    }
    setError("");
    setBusyAction(action);
    try {
      const active = action === "like" ? !liked : !helpful;
      const result = await engagementApi.setReviewAction(review.id, action, active);
      if (action === "like") {
        setLiked(result.active);
        setLikesCount(result.count);
      } else {
        setHelpful(result.active);
        setHelpfulCount(result.count);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your vote could not be saved.");
    } finally {
      setBusyAction("");
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const updated = await engagementApi.updateReview(review.id, editBody, editSpoiler);
      onUpdate?.(updated);
      setEditing(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your review could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteReview() {
    if (!window.confirm("Delete this review and its comments? This can’t be undone.")) return;
    setSaving(true);
    setError("");
    try {
      await engagementApi.deleteReview(review.id);
      onDelete?.(review.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your review could not be deleted.");
    } finally {
      setSaving(false);
    }
  }

  async function createComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const comment = await engagementApi.createComment(review.id, commentBody, commentSpoiler);
      setComments((current) => [...current, comment]);
      setCommentBody("");
      setCommentSpoiler(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your comment could not be added.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteComment(commentId: string) {
    try {
      await engagementApi.deleteComment(review.id, commentId);
      setComments((current) => current.filter((comment) => comment.id !== commentId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The comment could not be deleted.");
    }
  }

  return (
    <article className="review-card">
      <header className="review-card-header">
        <div className="review-author-mark">{review.username.slice(0, 1).toUpperCase()}</div>
        <div className="review-author">
          <strong>{review.username}</strong>
          <span>{formatReviewDate(review.createdAt)}{review.updatedAt !== review.createdAt ? " · edited" : ""}</span>
        </div>
        <Link className="review-movie-link" to={`/movie/${review.movieId}`}>
          {review.movieTitle}
        </Link>
      </header>

      {editing ? (
        <form className="review-edit-form" onSubmit={saveEdit}>
          <textarea
            required
            minLength={1}
            maxLength={10_000}
            aria-label="Edit your review"
            value={editBody}
            onChange={(event) => setEditBody(event.target.value)}
          />
          <label className="review-check"><input type="checkbox" checked={editSpoiler} onChange={(event) => setEditSpoiler(event.target.checked)} /> Contains spoilers</label>
          <div className="review-edit-actions">
            <button type="button" className="button button-outline" onClick={() => setEditing(false)}>Cancel</button>
            <button type="submit" className="button button-primary" disabled={saving}>{saving ? "Saving…" : "Save review"}</button>
          </div>
        </form>
      ) : (
        <div className="review-body">
          {review.spoiler && !revealed ? (
            <button className="spoiler-cover" onClick={() => setRevealed(true)}>
              <AlertTriangle size={17} /> Spoiler hidden · Reveal review
            </button>
          ) : (
            <>
              {review.spoiler && (
                <button className="spoiler-revealed" onClick={() => setRevealed(false)}>
                  Spoiler · Hide
                </button>
              )}
              <p>{review.body}</p>
            </>
          )}
        </div>
      )}

      {error && <p className="review-error" role="alert">{error}</p>}

      <footer className="review-actions">
        <button className={`review-action ${liked ? "is-active" : ""}`} onClick={() => changeAction("like")} disabled={busyAction === "like"}>
          <Heart size={15} fill={liked ? "currentColor" : "none"} /> Like <span>{likesCount}</span>
        </button>
        <button className={`review-action ${helpful ? "is-active" : ""}`} onClick={() => changeAction("helpful")} disabled={busyAction === "helpful"}>
          <ThumbsUp size={15} /> Helpful <span>{helpfulCount}</span>
        </button>
        <button className="review-action" onClick={() => setCommentsOpen((open) => !open)} aria-expanded={commentsOpen}>
          <MessageCircle size={15} /> Comments <span>{commentsOpen ? comments.length : review.commentsCount}</span>
          {commentsOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
        {review.isOwner && !editing && (
          <div className="review-owner-actions">
            <button className="review-action" onClick={() => setEditing(true)} aria-label="Edit review"><Pencil size={14} /></button>
            <button className="review-action review-delete" onClick={deleteReview} disabled={saving} aria-label="Delete review"><Trash2 size={14} /></button>
          </div>
        )}
      </footer>

      {commentsOpen && (
        <div className="review-comments">
          {loadingComments ? <p className="review-muted">Loading comments…</p> : comments.length ? (
            comments.map((comment) => (
              <div className="review-comment" key={comment.id}>
                <div className="review-comment-heading">
                  <strong>{comment.username}</strong>
                  {comment.spoiler && !revealedComments.has(comment.id) && <span><ShieldCheck size={12} /> Spoiler</span>}
                  {comment.isOwner && <button className="review-delete" onClick={() => deleteComment(comment.id)} aria-label="Delete comment"><Trash2 size={13} /></button>}
                </div>
                {comment.spoiler && !revealedComments.has(comment.id) ? (
                  <button
                    className="comment-spoiler-reveal"
                    onClick={() => setRevealedComments((current) => new Set(current).add(comment.id))}
                  >
                    Reveal spoiler comment
                  </button>
                ) : (
                  <>
                    {comment.spoiler && <button className="spoiler-revealed" onClick={() => setRevealedComments((current) => {
                      const next = new Set(current);
                      next.delete(comment.id);
                      return next;
                    })}>Spoiler · Hide</button>}
                    <p>{comment.body}</p>
                  </>
                )}
              </div>
            ))
          ) : <p className="review-muted">No comments yet. Start the conversation.</p>}

          {user ? (
            <form className="review-comment-form" onSubmit={createComment}>
              <textarea
                required
                maxLength={5_000}
                value={commentBody}
                onChange={(event) => setCommentBody(event.target.value)}
                placeholder="Add a thoughtful comment…"
                aria-label="Add a comment"
              />
              <div className="review-comment-submit">
                <label className="review-check"><input type="checkbox" checked={commentSpoiler} onChange={(event) => setCommentSpoiler(event.target.checked)} /> Spoiler</label>
                <button className="button button-outline" type="submit" disabled={saving || !commentBody.trim()}>
                  <Check size={14} /> Comment
                </button>
              </div>
            </form>
          ) : <Link className="review-signin" to="/login">Sign in to comment</Link>}
        </div>
      )}
    </article>
  );
}
