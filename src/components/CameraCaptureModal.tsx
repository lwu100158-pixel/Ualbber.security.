import React, { useEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { Camera, X, SwitchCamera, RotateCcw, Check, AlertCircle } from "lucide-react";
import { backdropCloseHandlers } from "../lib/backdropClose";

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  onClose,
  onCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: "environment" | "user") => {
      stopStream();
      setErrorMsg("");
      setIsLoading(true);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setIsLoading(false);
        setErrorMsg("目前環境無法直接開啟即時相機，你可以改用裝置內建相機拍照。");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err: any) {
        const name = err?.name || "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setErrorMsg("尚未允許相機權限，請在瀏覽器開啟相機權限，或改用下方裝置相機拍照。");
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setErrorMsg("這台裝置找不到可用的鏡頭，你可以改用裝置相機或上傳圖片。");
        } else {
          setErrorMsg("暫時無法啟動鏡頭，你可以改用下方裝置相機拍照。");
        }
      } finally {
        setIsLoading(false);
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      if (capturedUrl) {
        URL.revokeObjectURL(capturedUrl);
        setCapturedUrl(null);
      }
      setCapturedFile(null);
      setErrorMsg("");
      return;
    }

    if (!capturedUrl) {
      startCamera(facingMode);
    }

    return () => {
      stopStream();
    };
  }, [isOpen, facingMode, capturedUrl, startCamera, stopStream]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleTakePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `feedback-photo-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        const previewUrl = URL.createObjectURL(blob);
        stopStream();
        setCapturedFile(file);
        setCapturedUrl(previewUrl);
      },
      "image/jpeg",
      0.88
    );
  };

  const handleRetake = () => {
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedUrl(null);
    setCapturedFile(null);
  };

  const handleConfirm = () => {
    if (!capturedFile) return;
    onCapture(capturedFile);
    onClose();
  };

  const handleFallbackCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    onCapture(file);
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="拍照附加圖片"
      className="fixed inset-0 z-[200] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4 animate-fadeIn"
      {...backdropCloseHandlers(onClose)}
    >
      <div
        className="w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-lg bg-slate-900 sm:rounded-3xl border border-slate-800 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 py-3.5 border-b border-slate-800 text-white">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold">拍照附圖</h3>
              <p className="text-[11px] text-slate-400">
                {capturedUrl ? "確認照片是否清晰" : "對準畫面或問題處按下快門"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="關閉相機"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Camera Viewfinder / Preview */}
        <div className="relative flex-1 min-h-[320px] sm:min-h-[380px] bg-black flex items-center justify-center overflow-hidden">
          {capturedUrl ? (
            <img
              src={capturedUrl}
              alt="拍攝預覽"
              className="w-full h-full max-h-[65vh] object-contain"
            />
          ) : errorMsg ? (
            <div className="px-6 py-8 text-center space-y-4 max-w-sm">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-400 mx-auto flex items-center justify-center">
                <AlertCircle className="w-6 h-6" />
              </div>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{errorMsg}</p>
              <button
                type="button"
                onClick={() => fallbackInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                改用裝置相機拍攝
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full max-h-[65vh] object-cover ${
                  facingMode === "user" ? "scale-x-[-1]" : ""
                }`}
              />
              {isLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-white text-xs font-bold">
                  正在開啟相機...
                </div>
              )}
            </>
          )}

          <input
            ref={fallbackInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFallbackCapture}
            className="hidden"
          />
        </div>

        {/* Footer Controls */}
        <div className="shrink-0 px-5 py-4 bg-slate-900 border-t border-slate-800 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {capturedUrl ? (
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleRetake}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                重拍
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" />
                使用這張照片
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => fallbackInputRef.current?.click()}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                title="改用手機或裝置內建相機"
              >
                裝置相機
              </button>

              <button
                type="button"
                disabled={isLoading || Boolean(errorMsg)}
                onClick={handleTakePhoto}
                className="w-16 h-16 rounded-full border-4 border-white bg-emerald-500 hover:bg-emerald-400 active:scale-95 disabled:opacity-40 transition-all shadow-lg flex items-center justify-center cursor-pointer"
                aria-label="拍攝照片"
              >
                <Camera className="w-6 h-6 text-white" />
              </button>

              <button
                type="button"
                disabled={isLoading || Boolean(errorMsg)}
                onClick={() => setFacingMode((prev) => (prev === "environment" ? "user" : "environment"))}
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 transition-colors cursor-pointer"
                title="切換前後鏡頭"
                aria-label="切換前後鏡頭"
              >
                <SwitchCamera className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
