import React, { useState, useEffect, useRef } from 'react';
import { Button } from './Button';
import { ipoService } from '../../features/ipo-tracker/services/ipoService';
import toast from 'react-hot-toast';

export interface PreparedImage {
  file: File;
  previewUrl: string;
}

interface ScreenshotImporterProps {
  maxImages?: number;
  isReading: boolean;
  errorMsg: string | null;
  onImagesReady: (images: PreparedImage[]) => void;
  onReadClick: (images: PreparedImage[], signal: AbortSignal, requestId: string) => void;
  onCancelRead: () => void;
  onEnterManually: () => void;
  renderImageControls?: (img: PreparedImage, idx: number) => React.ReactNode;
  children?: React.ReactNode;
}

const resizeAndCompressImage = (file: File): Promise<PreparedImage> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxSide = 1600;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Compression failed'));
              return;
            }
            const compressed = new File(
              [blob],
              file.name.replace(/\.[^.]+$/, '') + '.jpg',
              { type: 'image/jpeg' }
            );
            const previewUrl = URL.createObjectURL(compressed);
            resolve({ file: compressed, previewUrl });
          },
          'image/jpeg',
          0.83
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
};

export const ScreenshotImporter: React.FC<ScreenshotImporterProps> = ({
  maxImages = 1,
  isReading,
  errorMsg,
  onImagesReady,
  onReadClick,
  onCancelRead,
  onEnterManually,
  renderImageControls,
  children
}) => {
  const [images, setImages] = useState<PreparedImage[]>([]);
  const [zoomedIdx, setZoomedIdx] = useState<number | null>(null);
  const [usage, setUsage] = useState<{ todayUsedByUser: number; dailyLimitPerUser: number } | null>(null);
  const [progressText, setProgressText] = useState('Reading image...');
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    ipoService.warmupHealth();
    ipoService
      .getAiUsage()
      .then((u) => setUsage({ todayUsedByUser: u.todayUsedByUser, dailyLimitPerUser: u.dailyLimitPerUser }))
      .catch(() => { });
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!isReading) {
      ipoService
        .getAiUsage()
        .then((u) => setUsage({ todayUsedByUser: u.todayUsedByUser, dailyLimitPerUser: u.dailyLimitPerUser }))
        .catch(() => { });
      return;
    }

    const startedAt = Date.now();
    setProgressText('Reading image...');

    const pollTimer = setInterval(async () => {
      const elapsed = Date.now() - startedAt;
      if (activeRequestId) {
        const live = await ipoService.getAiExtractionStatus(activeRequestId);
        if (live?.message) {
          setProgressText(live.message);
          return;
        }
      }
      if (elapsed >= 20000) {
        setProgressText('Google is busy, still trying backup models...');
      } else if (elapsed >= 8000) {
        setProgressText('Still reading...');
      }
    }, 1500);

    return () => clearInterval(pollTimer);
  }, [isReading, activeRequestId]);

  const handleFiles = async (fileList: FileList | File[]) => {
    if (isReading) return;
    const incoming = Array.from(fileList).filter((f) =>
      /^image\/(png|jpeg|jpg|webp)$/i.test(f.type)
    );
    if (incoming.length === 0) {
      toast.error('Please choose PNG, JPG, or WEBP images');
      return;
    }
    const allowed = incoming.slice(0, maxImages);
    try {
      const prepared = await Promise.all(allowed.map(resizeAndCompressImage));
      setImages((prev) => {
        const merged = maxImages === 1 ? prepared : [...prev, ...prepared].slice(0, maxImages);
        onImagesReady(merged);
        return merged;
      });
    } catch (err: any) {
      toast.error(err.message || 'Could not process image');
    }
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isReading) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        handleFiles(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [maxImages, isReading]);

  const startRead = () => {
    if (isReading || images.length === 0) return;
    const reqId = `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setActiveRequestId(reqId);
    onReadClick(images, ctrl.signal, reqId);
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setActiveRequestId(null);
    onCancelRead();
  };

  const displayError =
    errorMsg && errorMsg.trim().startsWith('{')
      ? "Google's AI is busy right now. Please try again in a minute, or enter the details manually."
      : errorMsg;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.5rem',
          padding: '0.6rem 0.85rem',
          borderRadius: '10px',
          background: 'var(--color-surface-container-low)',
          border: '1px solid var(--color-outline-variant)',
          fontSize: '0.78rem'
        }}
      >
        <span style={{ color: 'var(--color-on-surface-variant)' }}>
          The image is sent to Google Gemini to read the text. Crop out your name, phone number and account numbers first. The image is not stored.
        </span>
        {usage && (
          <strong style={{ whiteSpace: 'nowrap', color: 'var(--color-primary)' }}>
            AI reads today: {usage.todayUsedByUser} of {usage.dailyLimitPerUser}
          </strong>
        )}
      </div>

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
        }}
        style={{
          border: '2px dashed var(--color-outline-variant)',
          borderRadius: '12px',
          padding: '1rem',
          textAlign: 'center',
          background: 'var(--color-surface)'
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple={maxImages > 1}
          disabled={isReading}
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files?.length) handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <Button
            type="button"
            variant="outline"
            icon="upload"
            disabled={isReading}
            onClick={() => fileInputRef.current?.click()}
          >
            Paste or choose image{maxImages > 1 ? ` (up to ${maxImages})` : ''}
          </Button>
          {images.length > 0 && !isReading && (
            <Button type="button" variant="primary" icon="auto_awesome" onClick={startRead}>
              Read Screenshot{images.length > 1 ? 's' : ''}
            </Button>
          )}
          {isReading && (
            <Button type="button" variant="outline" onClick={handleCancel}>
              {progressText} (Cancel)
            </Button>
          )}
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--color-on-surface-muted)', marginTop: '6px' }}>
          Press <strong>Ctrl+V</strong> to paste from clipboard, drag &amp; drop, or select PNG/JPG/WEBP (max 5 MB).
        </div>
      </div>

      {displayError && (
        <div
          style={{
            padding: '0.75rem 0.9rem',
            borderRadius: '10px',
            background: 'rgba(220, 38, 38, 0.1)',
            color: 'var(--color-error)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.6rem',
            fontSize: '0.84rem'
          }}
        >
          <span style={{ flex: '1 1 200px' }}>{displayError}</span>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {images.length > 0 && (
              <Button type="button" variant="primary" disabled={isReading} onClick={startRead}>
                Try again
              </Button>
            )}
            <Button type="button" variant="outline" onClick={onEnterManually}>
              Enter manually
            </Button>
          </div>
        </div>
      )}

      {images.length > 0 && children && (
        <div style={{ minWidth: 0, width: '100%' }}>
          {children}
        </div>
      )}

      {images.length > 0 && !children && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr',
            gap: '1rem',
            alignItems: 'start'
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {images.map((img, idx) => (
              <div
                key={img.previewUrl}
                style={{
                  border: '1px solid var(--color-outline-variant)',
                  borderRadius: '10px',
                  padding: '0.6rem',
                  background: 'var(--color-surface-container-low)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '6px' }}>
                  <span style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                    Image {idx + 1} ({Math.round(img.file.size / 1024)} KB)
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => setZoomedIdx(zoomedIdx === idx ? null : idx)}
                      style={{ fontSize: '0.74rem', background: 'none', border: 'none', color: 'var(--color-primary)', cursor: 'pointer', fontWeight: 700 }}
                    >
                      {zoomedIdx === idx ? 'Reset zoom' : 'Zoom'}
                    </button>
                    <button
                      type="button"
                      disabled={isReading}
                      onClick={() => {
                        setImages((prev) => {
                          const next = prev.filter((_, i) => i !== idx);
                          onImagesReady(next);
                          return next;
                        });
                      }}
                      style={{ fontSize: '0.74rem', background: 'none', border: 'none', color: 'var(--color-error)', cursor: 'pointer', fontWeight: 700 }}
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <div style={{ overflow: 'auto', maxHeight: zoomedIdx === idx ? '420px' : '220px', borderRadius: '6px' }}>
                  <img
                    src={img.previewUrl}
                    alt={`Screenshot ${idx + 1}`}
                    style={{
                      width: zoomedIdx === idx ? '160%' : '100%',
                      height: 'auto',
                      display: 'block',
                      borderRadius: '6px'
                    }}
                  />
                </div>
                {renderImageControls && <div style={{ marginTop: '8px' }}>{renderImageControls(img, idx)}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
