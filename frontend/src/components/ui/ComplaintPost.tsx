"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Heart,
  MessageSquare,
  Share2,
  Bot,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  User,
  ArrowRight,
  Check,
  Send,
  Languages,
  Calendar,
  Sparkles,
  Link2
} from "lucide-react";
import type { Complaint, ComplaintComment, CommunityInitiative } from "@/lib/types";
import { CATEGORIES, PRIORITIES } from "@/lib/constants";
import { Badge } from "./Badge";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useTranslate } from "@/hooks/useTranslate";
import { useAuth } from "@/lib/auth/AuthContext";
import { communityService } from "@/services/communityService";

interface ComplaintPostProps {
  complaint: Complaint;
  onVote: (id: string) => void;
  highlighted?: boolean;
  onShared?: (id: string) => void;
  relatedInitiatives?: CommunityInitiative[];
  onSelectInitiative?: (initiativeId: string) => void;
}

export function ComplaintPost({
  complaint,
  onVote,
  highlighted = false,
  onShared,
  relatedInitiatives = [],
  onSelectInitiative,
}: ComplaintPostProps) {
  const [isVoting, setIsVoting] = useState(false);

  // Persisted Instagram-style comments + Community share highlight
  const [showReply, setShowReply] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [comments, setComments] = useState<ComplaintComment[]>([]);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);
  const [postingComment, setPostingComment] = useState(false);
  const [commentError, setCommentError] = useState("");
  const [isCopied, setIsCopied] = useState(false);

  const { isAuthenticated, user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const { t, formatRelativeTime, formatDateTime } = useI18n();

  // --- Dynamic Translation ---
  const { translate, isTranslating, isEnglish } = useTranslate();
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);

  useEffect(() => {
    if (isEnglish || !complaint.rawText) {
      return;
    }
    let cancelled = false;
    translate(complaint.rawText).then((result) => {
      if (!cancelled && result !== complaint.rawText) {
        setTranslatedText(result);
      }
    });
    return () => { cancelled = true; };
  }, [complaint.rawText, isEnglish, translate]);

  const effectiveTranslatedText = isEnglish ? null : translatedText;

  const category = CATEGORIES.find((c) => c.id === complaint.category);
  const priority = PRIORITIES.find((p) => p.id === complaint.priority);
  const isEscalated = complaint.communityVotes >= 50 || (complaint.escalationLevel && complaint.escalationLevel > 0) || complaint.status === 'action_taken' || complaint.status === 'resolved' || complaint.priority === 'critical';

  const handleVote = () => {
    setIsVoting(true);
    onVote(complaint.id);
    setTimeout(() => setIsVoting(false), 500);
  };

  const commentTargetId = complaint._apiId || complaint.id;
  const displayCommentsCount = commentsLoaded ? comments.length : (complaint.commentsCount ?? 0);

  const handleShare = async () => {
    const sharePath = `/community?highlight=${encodeURIComponent(complaint.id)}`;
    const shareUrl = `${window.location.origin}${sharePath}`;

    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Clipboard may be unavailable in non-HTTPS contexts
    }

    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2500);

    if (pathname !== "/community") {
      router.push(sharePath);
      return;
    }

    window.history.replaceState(null, "", sharePath);
    onShared?.(complaint.id);
  };

  const loadComments = async () => {
    if (!complaint._apiId) {
      setCommentsLoaded(true);
      return;
    }
    setLoadingComments(true);
    setCommentError("");
    try {
      const list = await communityService.listComments(commentTargetId);
      setComments(list);
      setCommentsLoaded(true);
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : "Failed to load comments.");
    } finally {
      setLoadingComments(false);
    }
  };

  const handleToggleComments = () => {
    const nextOpen = !showReply;
    setShowReply(nextOpen);
    if (nextOpen && !commentsLoaded) {
      void loadComments();
    }
  };

  const handleSubmitReply = async () => {
    const text = replyText.trim();
    if (!text) return;
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    if (!complaint._apiId) return;

    setPostingComment(true);
    setCommentError("");
    try {
      const posted = await communityService.addComment(commentTargetId, text);
      setComments((prev) => [...prev, posted]);
      setCommentsLoaded(true);
      setReplyText("");
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : "Could not post comment.");
    } finally {
      setPostingComment(false);
    }
  };

  return (
    <motion.article
      id={`complaint-${complaint.id}`}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`bg-bg-elevated rounded-2xl p-4 sm:p-6 mb-6 transition-all relative overflow-hidden ${
        highlighted
          ? "border-2 border-accent ring-2 ring-accent/30 shadow-lg shadow-accent/15 bg-accent/[0.03]"
          : "border border-border shadow-sm hover:shadow-md"
      }`}
    >
      {highlighted && (
        <div className="mb-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent/15 text-accent text-xs font-semibold">
          <Sparkles size={12} />
          <span>Shared Community Issue</span>
        </div>
      )}
      {/* Top Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-bg-surface flex items-center justify-center border border-border">
            <User size={20} className="text-text-secondary" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-text-primary">
                {complaint.reportingMode === "anonymous" ? t("post.anonymous") || "Anonymous Citizen" : t("post.verified") || "Verified Citizen"}
              </span>
              {complaint.reportingMode !== "anonymous" && (
                <ShieldCheck size={14} className="text-accent" />
              )}
            </div>
            <div className="text-xs text-text-secondary flex items-center gap-2">
              <span>{formatRelativeTime(complaint.createdAt)}</span>
              {complaint.location && (
                <>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <MapPin size={12} />
                    {complaint.location}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
        <Badge variant={priority?.id === "critical" ? "danger" : "default"}>
          {category ? t(`cat.${category.id}`) : complaint.category}
        </Badge>
      </div>

      {/* Content */}
      <div className="mb-4">
        <p className="text-text-primary text-base sm:text-lg leading-relaxed mb-1">
          {showOriginal || !effectiveTranslatedText ? complaint.rawText : effectiveTranslatedText}
        </p>

        {/* Translation toggle */}
        {effectiveTranslatedText && (
          <button
            onClick={() => setShowOriginal(!showOriginal)}
            className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-accent transition-colors cursor-pointer mb-2"
          >
            <Languages size={12} />
            {showOriginal ? t("post.viewTranslation") : t("post.viewOriginal")}
          </button>
        )}
        {isTranslating && !effectiveTranslatedText && (
          <span className="inline-flex items-center gap-1 text-xs text-text-muted mb-2">
            <Languages size={12} className="animate-pulse" />
            {t("post.translating")}
          </span>
        )}

        {/* Actual Uploaded Media */}
        {complaint.mediaUrls && complaint.mediaUrls.length > 0 ? (
          <div className={`grid gap-2 mb-4 ${complaint.mediaUrls.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {complaint.mediaUrls.map((url, idx) => (
              <div key={idx} className="w-full h-48 bg-bg-surface rounded-xl border border-border flex items-center justify-center overflow-hidden">
                <img src={url} alt={`Evidence ${idx + 1}`} className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        ) : complaint.category === "roads" ? (
          <div className="w-full h-48 bg-bg-surface rounded-xl border border-border flex items-center justify-center mb-4 overflow-hidden">
            <img src="/sectors/roads.png" alt="Pothole" className="w-full h-full object-cover opacity-80" />
          </div>
        ) : null}
      </div>

      {/* AI Routing Tag */}
      <AnimatePresence>
        {isEscalated ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            className="mb-4 bg-accent/5 border border-accent/20 rounded-xl p-3 flex items-start gap-3"
          >
            <Bot size={20} className="text-accent mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-accent uppercase tracking-wider mb-1 flex items-center gap-2">
                {complaint.priority === 'critical' ? t("post.criticalRouted") : t("comm.post.routed")}
                {complaint.aiConfidence !== undefined && (
                  <Badge variant="accent" size="sm">{t("post.matchPct", { pct: (complaint.aiConfidence * 100).toFixed(0) })}</Badge>
                )}
              </p>
              <p className="text-sm text-text-primary">
                {t("post.sentTo")} <span className="font-medium">{complaint.routedTo}</span> ({complaint.department})
              </p>
            </div>
          </motion.div>
        ) : (
          <div className="mb-4 bg-warning/5 border border-warning/20 rounded-xl p-3 flex items-start gap-3">
            <AlertTriangle size={20} className="text-warning mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-warning uppercase tracking-wider mb-1">
                {t("comm.post.pending")}
              </p>
              <p className="text-sm text-text-secondary">
                {t("post.needsVotes", { count: Math.max(0, 50 - complaint.communityVotes) })}
              </p>
              {/* Progress Bar */}
              <div className="w-full h-1.5 bg-border rounded-full mt-2 overflow-hidden">
                <div
                  className="h-full bg-warning transition-all duration-500"
                  style={{ width: `${Math.min(100, (complaint.communityVotes / 50) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Related NGO Initiatives */}
      {relatedInitiatives.length > 0 && (
        <div className="mb-4 rounded-xl bg-success/5 border border-success/20 p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-success uppercase tracking-wide">
            <Sparkles size={14} />
            {t("comm.init.relatedActionsTitle")}
          </div>
          <div className="space-y-2">
            {relatedInitiatives.map((init) => (
              <div
                key={init.id}
                className="flex flex-wrap items-center justify-between gap-2 bg-bg-elevated/80 rounded-lg px-3 py-2 border border-border text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-text-primary flex items-center gap-1.5 truncate">
                    <Link2 size={12} className="text-accent shrink-0" />
                    <span className="truncate">{init.title}</span>
                  </p>
                  <p className="text-[11px] text-text-muted flex items-center gap-2 mt-0.5">
                    <span>{init.organization?.name || init.organization_name}</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar size={10} />
                      {formatDateTime(init.starts_at)}
                    </span>
                  </p>
                </div>
                {onSelectInitiative && (
                  <button
                    type="button"
                    onClick={() => onSelectInitiative(init.id)}
                    className="inline-flex items-center gap-1 font-semibold text-accent hover:underline cursor-pointer shrink-0"
                  >
                    {t("comm.init.viewDetails")}
                    <ArrowRight size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action Bar */}
      <div className="flex items-center justify-between pt-4 border-t border-border/60">
        <div className="flex items-center gap-4 sm:gap-6">
          <button
            onClick={handleVote}
            className={`flex items-center gap-2 text-sm font-medium transition-colors ${isVoting ? 'text-rose-500 scale-110' : 'text-text-secondary hover:text-rose-500'}`}
          >
            <Heart size={20} className={complaint.communityVotes > 0 ? "fill-rose-100" : ""} />
            <span>{complaint.communityVotes}</span>
          </button>
          <button
            type="button"
            onClick={handleToggleComments}
            className={`flex items-center gap-2 text-sm font-medium transition-colors cursor-pointer ${showReply ? 'text-accent' : 'text-text-secondary hover:text-accent'}`}
          >
            <MessageSquare size={20} />
            <span>{displayCommentsCount > 0 ? displayCommentsCount : t("comm.post.reply")}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void handleShare();
            }}
            className="flex items-center gap-2 text-sm font-medium text-text-secondary hover:text-accent transition-colors cursor-pointer"
          >
            {isCopied ? <Check size={20} className="text-success" /> : <Share2 size={20} />}
            <span className={isCopied ? "text-success" : ""}>{isCopied ? "Link Copied!" : t("post.share")}</span>
          </button>
        </div>
      </div>

      {/* Instagram-Style Comment Section (Public read; login required to post) */}
      <AnimatePresence>
        {showReply && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="border-t border-border mt-4 pt-4 space-y-3"
          >
            <div className="flex items-center justify-between text-xs text-text-muted">
              <span className="font-semibold text-text-secondary">
                Comments ({displayCommentsCount})
              </span>
              {!isAuthenticated && (
                <span>View only — log in to comment</span>
              )}
            </div>

            {commentError && (
              <div className="p-2.5 rounded-xl bg-danger/10 border border-danger/30 text-xs text-danger">
                {commentError}
              </div>
            )}

            {loadingComments ? (
              <p className="text-xs text-text-muted py-2">Loading comments...</p>
            ) : comments.length === 0 ? (
              <p className="text-xs text-text-muted py-2">
                No comments yet. {isAuthenticated ? "Be the first to comment!" : "Log in to start the conversation."}
              </p>
            ) : (
              <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                {comments.map((comment) => {
                  const initial = (comment.author_name || "C").charAt(0).toUpperCase();
                  return (
                    <div key={comment.id} className="flex items-start gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-accent/15 text-accent flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                        {initial}
                      </div>
                      <div className="flex-1 min-w-0 text-sm">
                        <div className="leading-snug">
                          <span className="font-semibold text-text-primary mr-1.5">
                            {comment.author_name}
                          </span>
                          {comment.author_role === "admin" && (
                            <span className="inline-block text-[10px] px-1.5 py-0.2 rounded bg-accent/15 text-accent font-medium mr-1.5">
                              Admin
                            </span>
                          )}
                          {comment.author_role === "ngo" && (
                            <span className="inline-block text-[10px] px-1.5 py-0.2 rounded bg-success/15 text-success font-medium mr-1.5">
                              NGO
                            </span>
                          )}
                          <span className="text-text-secondary break-words">{comment.content}</span>
                        </div>
                        <p className="text-[11px] text-text-muted mt-0.5">
                          {formatRelativeTime(comment.created_at)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {isAuthenticated ? (
              <div className="flex items-center gap-2 pt-2 border-t border-border/50">
                <div className="w-8 h-8 rounded-full bg-accent/15 text-accent flex items-center justify-center text-xs font-bold shrink-0">
                  {(user?.name || "U").charAt(0).toUpperCase()}
                </div>
                <input
                  type="text"
                  placeholder={t("post.writeComment") || "Add a comment..."}
                  className="flex-1 bg-bg-surface border border-border rounded-full px-4 py-2 text-sm focus:outline-none focus:border-accent text-text-primary"
                  value={replyText}
                  maxLength={1000}
                  disabled={postingComment}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSubmitReply();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    void handleSubmitReply();
                  }}
                  disabled={!replyText.trim() || postingComment}
                  className="px-3.5 h-9 rounded-full bg-accent flex items-center justify-center gap-1.5 text-white text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed hover:bg-accent-hover transition-colors cursor-pointer"
                >
                  <Send size={14} />
                  <span>{postingComment ? "..." : "Post"}</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50 text-xs text-text-secondary bg-bg-surface/60 px-3 py-2.5 rounded-xl">
                <span>Want to join the discussion? Log in to post a comment.</span>
                <Link
                  href="/login"
                  className="font-semibold text-accent hover:underline shrink-0"
                >
                  Log in to Comment →
                </Link>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}
