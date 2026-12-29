import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { auth, storage } from "../firebase";

export async function uploadFileToStorage(
  file: File,
  folder: "posts/videos" | "posts/attachments" | "chat/attachments",
  onProgress?: (percent: number) => void
): Promise<string> {
  if (!auth.currentUser) {
    throw new Error("請先完成帳號驗證後再上傳大型檔案。");
  }

  const uid = auth.currentUser.uid;
  const safeName = file.name.replace(/[^a-zA-Z0-9._\-\u4e00-\u9fa5]/g, "_");
  const filePath = `${folder}/${uid}/${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 7)}_${safeName}`;
  const storageRef = ref(storage, filePath);

  return new Promise<string>((resolve, reject) => {
    const uploadTask = uploadBytesResumable(storageRef, file, {
      contentType: file.type || "application/octet-stream",
    });

    uploadTask.on(
      "state_changed",
      (snapshot) => {
        if (snapshot.totalBytes > 0 && onProgress) {
          const pct = Math.round(
            (snapshot.bytesTransferred / snapshot.totalBytes) * 100
          );
          onProgress(pct);
        }
      },
      (error: any) => {
        if (error?.code === "storage/unauthorized") {
          reject(
            new Error(
              "目前帳號暫無雲端上傳權限，請確認登入狀態或稍後再試。"
            )
          );
        } else {
          reject(
            new Error(error?.message || "檔案上傳至雲端儲存空間失敗，請稍後重試。")
          );
        }
      },
      async () => {
        try {
          const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
          resolve(downloadUrl);
        } catch (urlErr: any) {
          reject(new Error(urlErr?.message || "取得雲端檔案連結失敗"));
        }
      }
    );
  });
}
