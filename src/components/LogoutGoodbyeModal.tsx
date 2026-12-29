import React, { useEffect, useRef, useState } from "react";

interface LogoutGoodbyeModalProps {
  isOpen: boolean;
  userName: string;
  onFinish: () => void;
}

// Helper to load video stored in IndexedDB if present
export const getCustomVideoFromIndexedDB = (): Promise<string | null> => {
  return new Promise((resolve) => {
    try {
      if (typeof window === "undefined" || !("indexedDB" in window) || !window.indexedDB) {
        return resolve(null);
      }
      const request = indexedDB.open("GoodbyeVideoDB", 1);

      request.onupgradeneeded = () => {
        try {
          const db = request.result;
          if (!db.objectStoreNames.contains("videos")) {
            db.createObjectStore("videos");
          }
        } catch {
          // ignore
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          try { db.close(); } catch {}
        };

        try {
          const tx = db.transaction("videos", "readonly");

          const closeDb = () => {
            try { db.close(); } catch {}
          };

          tx.oncomplete = closeDb;
          tx.onerror = closeDb;
          tx.onabort = closeDb;

          const store = tx.objectStore("videos");
          const getReq = store.get("custom_logout_video");

          getReq.onsuccess = () => {
            if (getReq.result instanceof Blob) {
              const url = URL.createObjectURL(getReq.result);
              resolve(url);
            } else {
              resolve(null);
            }
          };

          getReq.onerror = () => {
            closeDb();
            resolve(null);
          };
        } catch {
          try { db.close(); } catch {}
          resolve(null);
        }
      };

      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

// Helper to save video blob into IndexedDB
export const saveCustomVideoToIndexedDB = (file: File | Blob): Promise<boolean> => {
  return new Promise((resolve) => {
    try {
      if (typeof window === "undefined" || !("indexedDB" in window) || !window.indexedDB) {
        return resolve(false);
      }
      const request = indexedDB.open("GoodbyeVideoDB", 1);

      request.onupgradeneeded = () => {
        try {
          const db = request.result;
          if (!db.objectStoreNames.contains("videos")) {
            db.createObjectStore("videos");
          }
        } catch {
          // ignore
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          try { db.close(); } catch {}
        };

        try {
          const tx = db.transaction("videos", "readwrite");

          const closeDb = () => {
            try { db.close(); } catch {}
          };

          tx.oncomplete = closeDb;
          tx.onerror = closeDb;
          tx.onabort = closeDb;

          const store = tx.objectStore("videos");
          const putReq = store.put(file, "custom_logout_video");

          putReq.onsuccess = () => {
            closeDb();
            resolve(true);
          };

          putReq.onerror = () => {
            closeDb();
            resolve(false);
          };
        } catch {
          try { db.close(); } catch {}
          resolve(false);
        }
      };

      request.onerror = () => resolve(false);
      request.onblocked = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
};

// Helper to check and automatically preload logout video into IndexedDB for current device
export const checkAndPreloadLogoutVideo = async (): Promise<boolean> => {
  try {
    const existingBlobUrl = await getCustomVideoFromIndexedDB();
    if (existingBlobUrl) {
      return true;
    }
    const res = await fetch("/logout_goodbye.mp4");
    if (!res.ok) return false;
    const blob = await res.blob();
    const file = new File([blob], "logout_goodbye.mp4", { type: "video/mp4" });
    const saved = await saveCustomVideoToIndexedDB(file);
    return saved;
  } catch (err) {
    console.warn("Preload logout video error:", err);
    return false;
  }
};

export const LogoutGoodbyeModal: React.FC<LogoutGoodbyeModalProps> = ({
  isOpen,
  onFinish,
}) => {
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    if (!isOpen) return;

    const timer = setTimeout(() => {
      onFinishRef.current();
    }, 2000);

    return () => {
      clearTimeout(timer);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[99980] bg-white/95 backdrop-blur-md flex flex-col items-center justify-center p-6 select-none animate-fadeIn">
      <div className="flex flex-col items-center justify-center gap-4">
        {/* 上方轉圈圈 */}
        <div className="w-12 h-12 rounded-full border-4 border-emerald-100 border-t-emerald-500 animate-spin" />

        {/* 下方「登出中...」字樣 */}
        <p className="text-xl font-bold text-slate-800 tracking-wider animate-pulse">
          登出中...
        </p>
      </div>
    </div>
  );
};
