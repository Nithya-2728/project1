import { useEffect, useState } from "react";
import { fetchAuthImageUrl } from "../api";

export default function AuthImage({ src, alt, token, className = "item-thumb" }) {
  const [image, setImage] = useState(null);

  useEffect(() => {
    if (!src || !token) return;
    let active = true;
    let currentUrl;
    fetchAuthImageUrl(src, token)
      .catch(() => null)
      .then((url) => {
        if (!active) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        currentUrl = url;
        setImage({ src, token, url });
      });
    return () => {
      active = false;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [src, token]);

  if (!src || !token) return null;
  if (image?.src !== src || image?.token !== token) {
    return <span className="photo-state">Loading photo…</span>;
  }
  if (!image.url) return <span className="photo-state">Photo unavailable</span>;
  return <img src={image.url} alt={alt} className={className} />;
}
