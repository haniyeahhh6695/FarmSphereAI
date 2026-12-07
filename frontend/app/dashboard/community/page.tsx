"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  BookOpen,
  MessageSquare,
  Heart,
  Plus,
  RefreshCw,
  Mic,
  Square,
  Image as ImageIcon,
  Share2,
  Globe,
  X,
  Volume2,
  Send,
  MapPin,
} from "lucide-react";
import DashboardLayout from "../../../components/DashboardLayout";
import { supabase } from "../../../lib/supabase";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type Comment = {
  id: string;
  post_id: string;
  author_id: string;
  author_name?: string;
  content: string;
  created_at: string;
};

type Post = {
  id: string;
  author_id: string;
  author_name?: string;
  author_location?: string;
  title: string;
  content: string;
  tags?: string[];
  audio_url?: string | null;
  media_urls?: string[];
  original_language?: string;
  likes_count: number;
  comments_count: number;
  user_has_liked?: boolean;
  created_at: string;
};

interface SpeechRecognitionEvent {
  results: {
    [key: number]: {
      [key: number]: {
        transcript: string;
      };
    };
  };
}

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिंदी (Hindi)" },
  { code: "mr", label: "मराठी (Marathi)" },
  { code: "kn", label: "ಕನ್ನಡ (Kannada)" },
  { code: "te", label: "తెలుగు (Telugu)" },
];

export default function CommunityPage() {
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [newTags, setNewTags] = useState("");
  const [selectedLanguage, setSelectedLanguage] = useState("en");
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Audio recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Photo uploads state
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Translation state per post
  const [translations, setTranslations] = useState<Record<string, { text: string; lang: string }>>({});
  const [translatingPostId, setTranslatingPostId] = useState<string | null>(null);

  // Comments state per post
  const [activeCommentsPostId, setActiveCommentsPostId] = useState<string | null>(null);
  const [commentsMap, setCommentsMap] = useState<Record<string, Comment[]>>({});
  const [commentInputMap, setCommentInputMap] = useState<Record<string, string>>({});
  const [loadingCommentsPostId, setLoadingCommentsPostId] = useState<string | null>(null);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      const res = await fetch(`${API_URL}/api/community/posts`, { headers });
      const data = await res.json();

      if (!res.ok) {
        setFetchError(data.error || `Server responded with status ${res.status}`);
        return;
      }

      if (data.posts && Array.isArray(data.posts)) {
        setPosts(data.posts);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Network error";
      setFetchError(`Could not connect to community service: ${message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPosts();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        fetchPosts();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchPosts]);

  // Prevent background page scrolling and handle Escape key when modal is open
  useEffect(() => {
    if (!showCreateModal) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowCreateModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showCreateModal]);

  // Audio recording handlers
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        setAudioBlob(audioBlob);
        setAudioPreviewUrl(URL.createObjectURL(audioBlob));
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);

      // Start Web Speech Recognition if available
      if (typeof window !== "undefined") {
        const win = window as unknown as {
          SpeechRecognition?: new () => unknown;
          webkitSpeechRecognition?: new () => unknown;
        };
        const SpeechRecognitionClass = win.SpeechRecognition || win.webkitSpeechRecognition;

        if (SpeechRecognitionClass) {
          const recognition = new SpeechRecognitionClass() as {
            lang: string;
            interimResults: boolean;
            start: () => void;
            onresult: (event: SpeechRecognitionEvent) => void;
          };
          recognition.lang = selectedLanguage === "hi" ? "hi-IN" : selectedLanguage === "mr" ? "mr-IN" : "en-IN";
          recognition.interimResults = true;
          recognition.onresult = (event: SpeechRecognitionEvent) => {
            const transcript = event.results[0][0].transcript;
            if (transcript) {
              setNewContent((prev) => (prev ? prev + " " + transcript : transcript));
            }
          };
          recognition.start();
        }
      }
    } catch {
      alert("Microphone permission is required to record voice posts.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
  };

  const discardRecording = () => {
    setAudioBlob(null);
    setAudioPreviewUrl(null);
    setRecordingSeconds(0);
  };

  // Photo handlers
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      setPhotoFiles((prev) => [...prev, ...files]);

      const previews = files.map((file) => URL.createObjectURL(file));
      setPhotoPreviews((prev) => [...prev, ...previews]);
    }
  };

  const removePhoto = (index: number) => {
    setPhotoFiles((prev) => prev.filter((_, i) => i !== index));
    setPhotoPreviews((prev) => prev.filter((_, i) => i !== index));
  };

  // Upload helper: converts File or Blob to base64 and uploads to backend
  const uploadMediaFile = async (fileOrBlob: File | Blob, fileName: string, contentType: string): Promise<string | null> => {
    const reader = new FileReader();
    const base64Promise = new Promise<string>((resolve, reject) => {
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(fileOrBlob);
    });

    const fileData = await base64Promise;

    const {
      data: { session },
    } = await supabase.auth.getSession();

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (session?.access_token) {
      headers["Authorization"] = `Bearer ${session.access_token}`;
    }

    const res = await fetch(`${API_URL}/api/community/upload`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        file_data: fileData,
        file_name: fileName,
        content_type: contentType,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to upload file");
    }
    return data.public_url || null;
  };

  // Create & Publish Post
  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();

    const hasText = newContent.trim().length > 0;
    const hasAudio = audioBlob !== null;
    const hasPhotos = photoFiles.length > 0;

    if (!hasText && !hasAudio && !hasPhotos) {
      setStatusMsg("Post cannot be empty. Please record voice, add text transcript, or attach a photo.");
      return;
    }

    setSubmitting(true);
    setStatusMsg(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        setStatusMsg("You must be logged in to publish a post.");
        setSubmitting(false);
        return;
      }

      // Parse tags
      const tagsArray = newTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      // 1. Upload audio if present
      let uploadedAudioUrl: string | null = null;
      if (audioBlob) {
        uploadedAudioUrl = await uploadMediaFile(audioBlob, `voice_${Date.now()}.webm`, "audio/webm");
      }

      // 2. Upload photos if present
      const uploadedMediaUrls: string[] = [];
      for (let i = 0; i < photoFiles.length; i++) {
        const url = await uploadMediaFile(photoFiles[i], photoFiles[i].name, photoFiles[i].type);
        if (url) uploadedMediaUrls.push(url);
      }

      // 3. Insert post via backend API
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      const res = await fetch(`${API_URL}/api/community/posts`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          title: newTitle.trim() || (hasText ? newContent.trim().slice(0, 50) : "Farmer Community Post"),
          content: newContent.trim(),
          tags: tagsArray,
          audio_url: uploadedAudioUrl,
          media_urls: uploadedMediaUrls,
          original_language: selectedLanguage,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setStatusMsg("Failed to publish post: " + (data.error || "Server error"));
      } else {
        setStatusMsg("Post published successfully!");
        setNewTitle("");
        setNewContent("");
        setNewTags("");
        discardRecording();
        setPhotoFiles([]);
        setPhotoPreviews([]);
        setShowCreateModal(false);
        fetchPosts();
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Please try again.";
      setStatusMsg(`Error publishing post: ${message}`);
    } finally {
      setSubmitting(false);
    }
  };

  // Toggle Like
  const handleToggleLike = async (postId: string) => {
    // Optimistic state update
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          const nextLiked = !p.user_has_liked;
          return {
            ...p,
            user_has_liked: nextLiked,
            likes_count: nextLiked ? p.likes_count + 1 : Math.max(0, p.likes_count - 1),
          };
        }
        return p;
      })
    );

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      const res = await fetch(`${API_URL}/api/community/posts/${encodeURIComponent(postId)}/like`, {
        method: "POST",
        headers,
      });

      if (!res.ok) {
        // Revert on failure
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id === postId) {
              const prevLiked = !p.user_has_liked;
              return {
                ...p,
                user_has_liked: prevLiked,
                likes_count: prevLiked ? p.likes_count + 1 : Math.max(0, p.likes_count - 1),
              };
            }
            return p;
          })
        );
      }
    } catch {
      // Revert if error
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id === postId) {
            const prevLiked = !p.user_has_liked;
            return {
              ...p,
              user_has_liked: prevLiked,
              likes_count: prevLiked ? p.likes_count + 1 : Math.max(0, p.likes_count - 1),
            };
          }
          return p;
        })
      );
    }
  };

  // Translation handler
  const handleTranslate = async (postId: string, text: string, targetLang: string) => {
    setTranslatingPostId(postId);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      const res = await fetch(`${API_URL}/api/community/translate`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          text,
          target_language: targetLang,
        }),
      });

      const data = await res.json();
      if (res.ok && data.translated_text) {
        setTranslations((prev) => ({
          ...prev,
          [postId]: { text: data.translated_text, lang: targetLang },
        }));
      }
    } catch {
      // Revert
    } finally {
      setTranslatingPostId(null);
    }
  };

  // Comments handlers
  const toggleCommentsDrawer = async (postId: string) => {
    if (activeCommentsPostId === postId) {
      setActiveCommentsPostId(null);
      return;
    }

    setActiveCommentsPostId(postId);
    if (!commentsMap[postId]) {
      setLoadingCommentsPostId(postId);
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (session?.access_token) {
          headers["Authorization"] = `Bearer ${session.access_token}`;
        }

        const res = await fetch(`${API_URL}/api/community/posts/${encodeURIComponent(postId)}/comments`, { headers });
        const data = await res.json();

        if (data.comments && Array.isArray(data.comments)) {
          setCommentsMap((prev) => ({ ...prev, [postId]: data.comments }));
        }
      } catch {
        // Fallback
      } finally {
        setLoadingCommentsPostId(null);
      }
    }
  };

  const handleAddComment = async (postId: string) => {
    const text = commentInputMap[postId];
    if (!text || !text.trim()) return;

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      const res = await fetch(`${API_URL}/api/community/posts/${encodeURIComponent(postId)}/comments`, {
        method: "POST",
        headers,
        body: JSON.stringify({ content: text.trim() }),
      });

      const data = await res.json();

      if (res.ok && data.comment) {
        setCommentsMap((prev) => ({
          ...prev,
          [postId]: [...(prev[postId] || []), data.comment],
        }));
        setCommentInputMap((prev) => ({ ...prev, [postId]: "" }));
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, comments_count: p.comments_count + 1 } : p))
        );
      }
    } catch {
      // Handle error
    }
  };

  // Share handler
  const handleSharePost = async (post: Post) => {
    const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/dashboard/community#post-${post.id}` : "";
    const shareData = {
      title: post.title,
      text: post.content,
      url: shareUrl,
    };

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share(shareData);
      } catch {
        // Fallback
      }
    } else if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl);
      alert("Post link copied to clipboard!");
    }
  };

  return (
    <DashboardLayout pageTitle="Farmer Community">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Banner */}
        <div className="flex flex-col gap-4 rounded-2xl bg-[#16591B] p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9BE7A0]">
              <BookOpen size={15} /> Farmer Community
            </div>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight">Farmer Discussions &amp; Voice Posts</h2>
            <p className="mt-1 text-xs sm:text-sm text-white/80">
              Share voice clips, photos, and farming guidance in your regional language.
            </p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#1DE527] px-4 py-2.5 text-xs font-bold text-[#12351A] shadow-xs transition hover:bg-[#19cf22]"
          >
            <Plus size={16} /> Create Voice/Photo Post
          </button>
        </div>

        {statusMsg && (
          <div className="flex items-center justify-between rounded-2xl border border-blue-200 bg-blue-50 p-4 text-xs font-semibold text-blue-800">
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg(null)} className="hover:underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Modal for creating post */}
        {showCreateModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4 md:p-6 backdrop-blur-sm overscroll-contain"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setShowCreateModal(false);
              }
            }}
          >
            <div
              className="flex flex-col w-full max-w-lg max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] md:max-h-[85vh] rounded-[2rem] bg-white shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header — Fixed / Sticky */}
              <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 flex-shrink-0 bg-white">
                <h3 className="text-lg font-bold text-[#12351A]">New Multimedia Farmer Post</h3>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition"
                  aria-label="Close modal"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Form wrapping scrollable content and fixed footer */}
              <form onSubmit={handleCreatePost} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                {/* Scrollable Form Content */}
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-4 space-y-4">
                  {/* Language Select */}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#52715A]">Original Language</label>
                    <select
                      value={selectedLanguage}
                      onChange={(e) => setSelectedLanguage(e.target.value)}
                      className="w-full rounded-xl border border-[#16591B]/20 bg-white p-2.5 text-xs font-semibold text-[#16591B] outline-none"
                    >
                      {LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Title */}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#52715A]">Post Title (Optional)</label>
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="e.g. Tomato leaf curl observations in my field"
                      className="w-full rounded-xl border border-[#16591B]/20 p-3 text-xs outline-none focus:border-[#16591B]"
                    />
                  </div>

                  {/* Tags */}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#52715A]">Tags (Comma separated, optional)</label>
                    <input
                      type="text"
                      value={newTags}
                      onChange={(e) => setNewTags(e.target.value)}
                      placeholder="e.g. tomato, leaf-curl, pest-control"
                      className="w-full rounded-xl border border-[#16591B]/20 p-3 text-xs outline-none focus:border-[#16591B]"
                    />
                  </div>

                  {/* Voice Recording Widget */}
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2">
                    <span className="block text-xs font-bold text-[#16591B]">Voice Recording</span>

                    {!isRecording && !audioPreviewUrl && (
                      <button
                        type="button"
                        onClick={startRecording}
                        className="flex items-center gap-2 rounded-xl bg-[#16591B] px-4 py-2.5 text-xs font-bold text-white shadow transition hover:bg-[#124716]"
                      >
                        <Mic size={16} /> Start Voice Recording
                      </button>
                    )}

                    {isRecording && (
                      <div className="flex items-center gap-3">
                        <span className="flex h-3 w-3 rounded-full bg-red-600 animate-pulse" />
                        <span className="text-xs font-bold text-red-700">
                          Recording... 00:{recordingSeconds < 10 ? `0${recordingSeconds}` : recordingSeconds}
                        </span>
                        <button
                          type="button"
                          onClick={stopRecording}
                          className="ml-auto flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white shadow hover:bg-red-700"
                        >
                          <Square size={12} /> Stop
                        </button>
                      </div>
                    )}

                    {audioPreviewUrl && (
                      <div className="space-y-2 pt-1">
                        <audio controls src={audioPreviewUrl} className="w-full h-8" />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={discardRecording}
                            className="text-[11px] font-semibold text-red-600 hover:underline"
                          >
                            Discard Voice Recording
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Text Content / Transcript */}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#52715A]">
                      {audioPreviewUrl ? "Editable Transcript" : "Text Content"}
                    </label>
                    <textarea
                      value={newContent}
                      onChange={(e) => setNewContent(e.target.value)}
                      placeholder="Write your farmer question, experience, or crop observation here..."
                      rows={4}
                      className="w-full rounded-xl border border-[#16591B]/20 p-3 text-xs outline-none focus:border-[#16591B]"
                    />
                  </div>

                  {/* Photo Attachments */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-[#52715A]">Attach Photos</label>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-1 text-xs font-bold text-[#16591B] hover:underline"
                      >
                        <ImageIcon size={14} /> Add Image
                      </button>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handlePhotoSelect}
                      className="hidden"
                    />

                    {photoPreviews.length > 0 && (
                      <div className="grid grid-cols-4 gap-2 pt-2">
                        {photoPreviews.map((preview, idx) => (
                          <div key={idx} className="relative aspect-square rounded-xl overflow-hidden border border-gray-200">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={preview} alt="Upload preview" className="h-full w-full object-cover" />
                            <button
                              type="button"
                              onClick={() => removePhoto(idx)}
                              className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black"
                              aria-label="Remove image"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Modal Footer — Fixed / Sticky Action Buttons */}
                <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-6 py-4 flex-shrink-0 bg-white">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="rounded-xl px-4 py-2.5 text-xs font-semibold text-[#52715A] hover:bg-gray-100 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl bg-[#16591B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#124716] disabled:opacity-50 shadow-md transition"
                  >
                    {submitting ? "Publishing..." : "Publish Post"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Posts List */}
        <div className="rounded-2xl border border-[#16591B]/12 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-[#12351A]">Recent Farmer Discussions</h3>
            <button
              onClick={() => fetchPosts()}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#16591B] hover:bg-emerald-50 transition"
              title="Refresh feed"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              <span>Refresh</span>
            </button>
          </div>

          {fetchError && (
            <div className="mb-4 flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-800">
              <span>{fetchError}</span>
              <button
                onClick={() => fetchPosts()}
                className="flex items-center gap-1 rounded-lg bg-red-100 px-3 py-1.5 text-xs font-bold text-red-900 hover:bg-red-200 transition"
              >
                <RefreshCw size={12} /> Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 p-8 text-sm text-[#16591B]">
              <RefreshCw size={18} className="animate-spin" /> Loading community posts...
            </div>
          ) : posts.length === 0 ? (
            <div className="space-y-3 p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-[#16591B]">
                <BookOpen size={24} />
              </div>
              <h4 className="text-sm font-bold text-[#12351A]">No Community Posts Yet</h4>
              <p className="mx-auto max-w-md text-xs text-[#52715A]">
                Be the first farmer in your region to record a voice clip or share a photo with the community.
              </p>
              <button
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#16591B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#124716]"
              >
                <Plus size={14} /> Create First Post
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {posts.map((post) => {
                const translation = translations[post.id];
                const comments = commentsMap[post.id] || [];
                const isCommentsOpen = activeCommentsPostId === post.id;

                return (
                  <div id={`post-${post.id}`} key={post.id} className="space-y-3 rounded-2xl border border-white/80 bg-white/80 p-5 shadow-sm">
                    {/* Author & Header */}
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1DE527]/20 text-[#16591B] font-bold text-xs">
                          {(post.author_name || "F").charAt(0)}
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-[#12351A]">{post.author_name || "Farmer"}</h4>
                          <p className="flex items-center gap-1 text-[11px] text-[#52715A]">
                            <MapPin size={10} /> {post.author_location || "India"} · {new Date(post.created_at).toLocaleDateString()}
                          </p>
                        </div>
                      </div>

                      {/* Translate Action Dropdown */}
                      <div className="flex items-center gap-1">
                        <Globe size={14} className="text-[#52715A]" />
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) {
                              handleTranslate(post.id, post.content, e.target.value);
                            }
                          }}
                          className="bg-transparent text-[11px] font-semibold text-[#16591B] outline-none cursor-pointer"
                        >
                          <option value="" disabled>
                            Translate
                          </option>
                          {LANGUAGES.map((l) => (
                            <option key={l.code} value={l.code}>
                              {l.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Title */}
                    {post.title && <h5 className="text-sm font-bold text-[#12351A]">{post.title}</h5>}

                    {/* Tags */}
                    {post.tags && post.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {post.tags.map((tag, tagIdx) => (
                          <span
                            key={tagIdx}
                            className="inline-flex items-center rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 border border-emerald-200/60"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Audio Player Component */}
                    {post.audio_url && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-1">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#16591B]">
                          <Volume2 size={15} /> Original Voice Recording
                        </div>
                        <audio controls src={post.audio_url} className="w-full h-8" />
                      </div>
                    )}

                    {/* Original Content / Transcript */}
                    <p className="text-xs leading-relaxed text-[#52715A] whitespace-pre-wrap">{post.content}</p>

                    {/* Translation Banner (preserves original text above) */}
                    {translatingPostId === post.id ? (
                      <div className="flex items-center gap-2 rounded-xl bg-blue-50 p-3 text-xs text-blue-700">
                        <RefreshCw size={14} className="animate-spin" /> Translating post...
                      </div>
                    ) : translation ? (
                      <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3 space-y-1 text-xs">
                        <span className="font-bold text-blue-900 block">Translated ({translation.lang.toUpperCase()}):</span>
                        <p className="text-blue-800 leading-relaxed">{translation.text}</p>
                      </div>
                    ) : null}

                    {/* Attached Photo Gallery */}
                    {post.media_urls && post.media_urls.length > 0 && (
                      <div className={`grid gap-2 pt-1 ${post.media_urls.length === 1 ? "grid-cols-1" : "grid-cols-2 sm:grid-cols-3"}`}>
                        {post.media_urls.map((imgUrl, imgIdx) => (
                          <div key={imgIdx} className="overflow-hidden rounded-xl border border-gray-100 max-h-60">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={imgUrl} alt="Attached farm media" className="h-full w-full object-cover" />
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Post Actions Bar */}
                    <div className="flex items-center justify-between border-t border-[#16591B]/5 pt-3 text-xs text-[#52715A]">
                      {/* Like button */}
                      <button
                        onClick={() => handleToggleLike(post.id)}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded-lg transition ${
                          post.user_has_liked ? "text-red-600 bg-red-50" : "hover:bg-gray-100 text-[#52715A]"
                        }`}
                      >
                        <Heart size={15} className={post.user_has_liked ? "fill-red-600 text-red-600" : ""} />
                        <span className="font-bold">{post.likes_count || 0}</span>
                      </button>

                      {/* Comments toggle button */}
                      <button
                        onClick={() => toggleCommentsDrawer(post.id)}
                        className="flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-gray-100 transition"
                      >
                        <MessageSquare size={15} />
                        <span className="font-bold">{post.comments_count || 0} Comments</span>
                      </button>

                      {/* Share button */}
                      <button
                        onClick={() => handleSharePost(post)}
                        className="flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-gray-100 transition text-[#16591B] font-semibold"
                      >
                        <Share2 size={15} /> Share
                      </button>
                    </div>

                    {/* Comments Drawer */}
                    {isCommentsOpen && (
                      <div className="mt-3 border-t border-gray-100 pt-3 space-y-3">
                        <h6 className="text-xs font-bold text-[#12351A]">Comments</h6>

                        {loadingCommentsPostId === post.id ? (
                          <div className="text-xs text-[#52715A] flex items-center gap-1">
                            <RefreshCw size={12} className="animate-spin" /> Loading comments...
                          </div>
                        ) : comments.length === 0 ? (
                          <p className="text-[11px] text-[#52715A]">No comments yet. Be the first to comment.</p>
                        ) : (
                          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                            {comments.map((c) => (
                              <div key={c.id} className="rounded-xl bg-[#F2F2E7]/80 p-2.5 text-xs space-y-1">
                                <div className="flex justify-between font-bold text-[#12351A] text-[11px]">
                                  <span>{c.author_name || "Farmer"}</span>
                                  <span className="text-[10px] text-[#52715A] font-normal">
                                    {new Date(c.created_at).toLocaleDateString()}
                                  </span>
                                </div>
                                <p className="text-[#52715A] leading-relaxed">{c.content}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Add comment input */}
                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={commentInputMap[post.id] || ""}
                            onChange={(e) =>
                              setCommentInputMap((prev) => ({ ...prev, [post.id]: e.target.value }))
                            }
                            placeholder="Write a comment..."
                            className="flex-1 rounded-xl border border-[#16591B]/20 bg-white px-3 py-2 text-xs outline-none focus:border-[#16591B]"
                          />
                          <button
                            onClick={() => handleAddComment(post.id)}
                            className="rounded-xl bg-[#16591B] px-3 py-2 text-xs font-bold text-white hover:bg-[#124716]"
                          >
                            <Send size={14} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
