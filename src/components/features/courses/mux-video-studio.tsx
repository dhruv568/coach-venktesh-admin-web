"use client";

import * as React from "react";
import Hls from "hls.js";
import {
  Archive,
  CheckCircle2,
  CloudUpload,
  Play,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { adminApi } from "@/lib/api/endpoints";
import type { AdminLesson } from "@/lib/api/types";
import { formatDuration, formatIstDateTime } from "@/lib/utils";
import { useAdminUi } from "@/components/providers/app-providers";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";

export function MuxVideoStudio({
  courseId,
  lesson,
  onUpdated,
}: {
  courseId: string;
  lesson: AdminLesson;
  onUpdated: () => Promise<void>;
}) {
  const { toast, confirm } = useAdminUi();
  const [metaDraft, setMetaDraft] = React.useState<{
    lessonId: string;
    title: string;
    description: string;
  } | null>(null);
  const videoTitle =
    metaDraft?.lessonId === lesson.id ? metaDraft.title : lesson.videoTitle || lesson.title;
  const videoDescription =
    metaDraft?.lessonId === lesson.id ? metaDraft.description : lesson.videoDescription || "";
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [busyAction, setBusyAction] = React.useState(false);
  const [previewData, setPreviewData] = React.useState<{
    url: string;
    expiresAt: string;
    policy?: string;
  } | null>(null);

  const xhrRef = React.useRef<XMLHttpRequest | null>(null);
  const videoElRef = React.useRef<HTMLVideoElement | null>(null);

  // Attach HLS player when signed preview modal opens
  React.useEffect(() => {
    const videoEl = videoElRef.current;
    if (!previewData || !videoEl) return;

    if (videoEl.canPlayType("application/vnd.apple.mpegurl")) {
      videoEl.src = previewData.url;
      return;
    }

    if (Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });
      hls.loadSource(previewData.url);
      hls.attachMedia(videoEl);
      return () => {
        hls.destroy();
      };
    }

    videoEl.src = previewData.url;
  }, [previewData]);

  const status = lesson.videoProcessingStatus || "NOT_UPLOADED";
  const hasExistingAsset = Boolean(lesson.muxAssetId || status === "READY");

  const startUpload = async () => {
    if (!selectedFile) {
      toast("Select a video file (.mp4, .mov, .webm, .mkv) first.", "error");
      return;
    }

    if (hasExistingAsset) {
      const ok = await confirm({
        title: "Replace Existing Lesson Video?",
        description:
          "Replacing this video preserves history in lesson_video_history and transitions the lesson until the new Mux asset is READY.",
        confirmLabel: "Replace Video",
        destructive: true,
      });
      if (!ok) return;
    }

    setUploading(true);
    setProgress(0);
    try {
      const init = await adminApi.prepareMuxUpload(courseId, lesson.id, {
        fileName: selectedFile.name,
        mimeType: selectedFile.type || "video/mp4",
        fileSizeBytes: selectedFile.size,
        ...(videoTitle.trim() ? { videoTitle: videoTitle.trim() } : {}),
        ...(videoDescription.trim() ? { videoDescription: videoDescription.trim() } : {}),
        replaceExisting: hasExistingAsset,
        corsOrigin: window.location.origin,
      });

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhrRef.current = xhr;
        xhr.open("PUT", init.uploadUrl, true);
        xhr.setRequestHeader("Content-Type", selectedFile.type || "video/mp4");
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable && evt.total > 0) {
            setProgress(Math.round((evt.loaded / evt.total) * 100));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Mux direct upload failed with status ${xhr.status}`));
        };
        xhr.onerror = () => reject(new Error("Network error uploading directly to Mux."));
        xhr.onabort = () => reject(new Error("Direct upload cancelled by administrator."));
        xhr.send(selectedFile);
      });

      xhrRef.current = null;
      await adminApi.refreshMuxStatus(courseId, lesson.id);
      toast("Video uploaded directly to Mux. Processing status synced.", "success");
      setSelectedFile(null);
      await onUpdated();
    } catch (e) {
      xhrRef.current = null;
      toast(e instanceof Error ? e.message : "Mux direct upload stopped.", "error");
      await onUpdated();
    } finally {
      setUploading(false);
    }
  };

  const handleCancelUpload = async () => {
    if (xhrRef.current) {
      xhrRef.current.abort();
      xhrRef.current = null;
    }
    setBusyAction(true);
    try {
      await adminApi.cancelMuxUpload(courseId, lesson.id);
      toast("Mux direct upload cancelled.", "info");
      await onUpdated();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not cancel upload.", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const handleRefreshStatus = async () => {
    setBusyAction(true);
    try {
      const updated = (await adminApi.refreshMuxStatus(courseId, lesson.id)) as {
        videoProcessingStatus?: string;
      };
      toast(`Mux video status: ${updated.videoProcessingStatus || "synced"}`, "info");
      await onUpdated();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to refresh Mux status.", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const handlePreviewSigned = async () => {
    setBusyAction(true);
    try {
      const res = await adminApi.previewMuxMedia(courseId, lesson.id);
      setPreviewData(res);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not mint signed playback preview.", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const handlePublishLesson = async () => {
    setBusyAction(true);
    try {
      await adminApi.publishLesson(courseId, lesson.id);
      toast("Lesson published.", "success");
      await onUpdated();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not publish lesson.", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const handleArchiveVideo = async () => {
    const ok = await confirm({
      title: "Archive Lesson Video?",
      description:
        "Clears the active signed playback reference, reverts the lesson to DRAFT, and records history cleanly.",
      confirmLabel: "Archive Video",
      destructive: true,
    });
    if (!ok) return;

    setBusyAction(true);
    try {
      await adminApi.archiveMuxVideo(courseId, lesson.id, false);
      toast("Lesson video archived.", "success");
      await onUpdated();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to archive lesson video.", "error");
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[var(--text-heading)]">Mux Video Delivery:</span>
          <StatusBadge status={status} />
          <span className="text-[var(--text-muted)]">
            Policy: <strong>{lesson.muxPlaybackPolicy || "signed"}</strong> · Duration:{" "}
            {formatDuration(lesson.durationSeconds)}
          </span>
        </div>
        {lesson.muxAssetId && (
          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            Asset: {lesson.muxAssetId}
          </span>
        )}
      </div>

      {lesson.videoErrorSummary && (
        <div className="rounded-xl border border-[#b3261e]/35 bg-[#b3261e]/10 px-3 py-2 text-xs text-[#b3261e] dark:text-[#fca5a5]">
          {lesson.videoErrorSummary}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor={`vtitle-${lesson.id}`}>Video Title</Label>
          <Input
            id={`vtitle-${lesson.id}`}
            value={videoTitle}
            onChange={(e) =>
              setMetaDraft({
                lessonId: lesson.id,
                title: e.target.value,
                description: videoDescription,
              })
            }
            placeholder="Lesson video title"
          />
        </div>
        <div>
          <Label htmlFor={`vdesc-${lesson.id}`}>Video Description</Label>
          <Input
            id={`vdesc-${lesson.id}`}
            value={videoDescription}
            onChange={(e) =>
              setMetaDraft({
                lessonId: lesson.id,
                title: videoTitle,
                description: e.target.value,
              })
            }
            placeholder="Optional video summary"
          />
        </div>
        <div>
          <Label htmlFor={`vfile-${lesson.id}`}>Video File (.mp4, .mov, .webm)</Label>
          <Input
            id={`vfile-${lesson.id}`}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,video/x-matroska,video/mpeg"
            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
            className="pt-2 text-xs"
          />
        </div>
      </div>

      {uploading && (
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-semibold text-[var(--text-heading)]">
            <span>Streaming directly to Mux signed upload URL…</span>
            <span>{progress}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
            <div
              className="h-full brand-gold-gradient transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="gold"
          loading={uploading}
          disabled={!selectedFile || busyAction}
          onClick={() => void startUpload()}
        >
          <CloudUpload className="h-3.5 w-3.5" />
          {hasExistingAsset ? "Replace Video" : "Direct Upload to Mux"}
        </Button>

        {(uploading || status === "UPLOADING") && (
          <Button size="sm" variant="danger" loading={busyAction} onClick={() => void handleCancelUpload()}>
            <XCircle className="h-3.5 w-3.5" />
            Cancel Upload
          </Button>
        )}

        <Button
          size="sm"
          variant="outline"
          loading={busyAction}
          onClick={() => void handleRefreshStatus()}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Status
        </Button>

        {status === "READY" && (
          <Button
            size="sm"
            variant="primary"
            loading={busyAction}
            onClick={() => void handlePreviewSigned()}
          >
            <Play className="h-3.5 w-3.5" />
            Preview Signed Stream
          </Button>
        )}

        {lesson.publicationStatus !== "PUBLISHED" && (
          <Button
            size="sm"
            variant="secondary"
            loading={busyAction}
            disabled={status !== "READY"}
            title={status !== "READY" ? "Video must be READY before publishing lesson" : undefined}
            onClick={() => void handlePublishLesson()}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Publish Lesson
          </Button>
        )}

        {(lesson.muxAssetId || lesson.muxUploadId) && (
          <Button
            size="sm"
            variant="ghost"
            loading={busyAction}
            className="text-[#b3261e] dark:text-[#fca5a5]"
            onClick={() => void handleArchiveVideo()}
          >
            <Archive className="h-3.5 w-3.5" />
            Archive Video
          </Button>
        )}
      </div>

      {lesson.videoHistory?.length > 0 && (
        <details className="text-xs text-[var(--text-muted)]">
          <summary className="cursor-pointer font-semibold hover:text-[var(--text-heading)]">
            Video Asset History ({lesson.videoHistory.length})
          </summary>
          <div className="mt-2 space-y-1">
            {lesson.videoHistory.map((h) => (
              <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-1">
                <span>
                  <strong>{h.action}</strong> · {h.processingStatus}
                  {h.muxAssetId ? ` · ${h.muxAssetId}` : ""}
                </span>
                <span>{formatIstDateTime(h.createdAt)}</span>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Signed Mux HLS Video Preview Modal */}
      <Dialog open={Boolean(previewData)} onOpenChange={(open) => !open && setPreviewData(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Signed Video Preview — {lesson.title}</DialogTitle>
            <DialogDescription>
              Streaming with short-lived RS256 signed Mux playback token. Expires{" "}
              {previewData ? formatIstDateTime(previewData.expiresAt) : ""}.
            </DialogDescription>
          </DialogHeader>
          <div className="overflow-hidden rounded-xl bg-black aspect-video">
            <video
              ref={videoElRef}
              controls
              playsInline
              className="h-full w-full"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewData(null)}>
              Close Preview
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
