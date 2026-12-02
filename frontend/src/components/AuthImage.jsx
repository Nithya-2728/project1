import { useEffect, useState } from "react";
import { fetchAuthImageUrl } from "../api";

export default function AuthImage({ src, alt, token, className = "item-thumb" }) {
  const [blobUrl, setBlobUrl] = useState(null);

  useEffect(() => {
    let active = true;
    let currentUrl = null;
    if (!src || !token) return;
    fetchAuthImageUrl(src, token).then((url) => {
      if (active && url) {
        currentUrl = url;
        setBlobUrl(url);
      }
    });
    return () => {
      active = false;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [src, token]);

  if (!src) return null;
  if (!blobUrl) {
    return <div style={{ padding: "1rem", background: "#f1f5f9", borderRadius: 8 }}>Loading photo...</div>;
  }
  return <img src={blobUrl} alt={alt} className={className} />;
}
