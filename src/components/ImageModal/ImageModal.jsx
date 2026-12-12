import React, { useContext, useEffect } from "react";
import "./ImageModal.css";
import { AppContext } from "../../context/AppContext";

const ImageModal = () => {
  const { lightboxImage, setLightboxImage } = useContext(AppContext);

  useEffect(() => {
    if (!lightboxImage) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setLightboxImage(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxImage, setLightboxImage]);

  if (!lightboxImage) return null;

  return (
    <div
      className="lightbox-overlay"
      onClick={() => setLightboxImage(null)}
      role="dialog"
      aria-modal="true"
    >
      <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
        <div className="lightbox-actions">
          <a
            href={lightboxImage}
            target="_blank"
            rel="noopener noreferrer"
            className="lightbox-open"
          >
            Open original
          </a>
          <button
            type="button"
            className="lightbox-close"
            onClick={() => setLightboxImage(null)}
            aria-label="Close image preview"
          >
            ×
          </button>
        </div>
        <img src={lightboxImage} alt="Preview" className="lightbox-img" />
      </div>
    </div>
  );
};

export default ImageModal;
