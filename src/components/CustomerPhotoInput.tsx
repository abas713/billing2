import React, { useEffect, useRef, useState } from 'react';
import { Camera, Upload, Trash2, SwitchCamera, X, Check } from 'lucide-react';
import { BTN_PRIMARY, BTN_SECONDARY } from './ui';

interface CustomerPhotoInputProps {
  value: string;
  onChange: (dataUrl: string) => void;
}

const MAX_DATA_URL_LENGTH = 190_000;

function compressImageElement(
  source: HTMLImageElement | HTMLVideoElement,
  naturalWidth: number,
  naturalHeight: number,
): string {
  const attempts = [
    { maxWidth: 720, quality: 0.72 },
    { maxWidth: 560, quality: 0.6 },
    { maxWidth: 420, quality: 0.5 },
  ];

  for (const { maxWidth, quality } of attempts) {
    const scale = naturalWidth > maxWidth ? maxWidth / naturalWidth : 1;
    const width = Math.max(1, Math.round(naturalWidth * scale));
    const height = Math.max(1, Math.round(naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.drawImage(source, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= MAX_DATA_URL_LENGTH) {
      return dataUrl;
    }
  }
  return '';
}

function readAndCompressFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const compressed = compressImageElement(img, img.naturalWidth, img.naturalHeight);
        if (!compressed) {
          reject(new Error('Ukuran gambar terlalu besar setelah dikompresi. Gunakan foto lain.'));
        } else {
          resolve(compressed);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function CustomerPhotoInput({ value, onChange }: CustomerPhotoInputProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const captureInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      captureInputRef.current?.click();
      return;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setFacingMode(mode);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 30);
    } catch {
      setError('Akses kamera langsung tidak tersedia atau ditolak. Membuka pemilih kamera/file alternatif...');
      captureInputRef.current?.click();
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) {
      setError('Kamera belum siap. Tunggu sebentar lalu coba lagi.');
      return;
    }
    const compressed = compressImageElement(video, video.videoWidth, video.videoHeight);
    if (!compressed) {
      setError('Gagal mengompresi hasil tangkapan kamera.');
      return;
    }
    onChange(compressed);
    stopCamera();
    setError('');
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Pilih file gambar (JPG, PNG, atau WebP).');
      return;
    }
    setProcessing(true);
    setError('');
    try {
      const compressed = await readAndCompressFile(file);
      onChange(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setProcessing(false);
    }
  };

  const approxKb = value ? Math.round((value.length * 0.75) / 1024) : 0;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          <Camera className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
          <span>Foto Lokasi / Rumah / Perangkat ONT (Opsional)</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={processing}
            className={`${BTN_SECONDARY} !py-1.5 !px-2.5 !text-xs`}
          >
            <Upload className="w-3.5 h-3.5" />
            {processing ? 'Memproses...' : 'Unggah File'}
          </button>
          {!cameraActive && (
            <button
              type="button"
              onClick={() => void startCamera(facingMode)}
              className={`${BTN_SECONDARY} !py-1.5 !px-2.5 !text-xs`}
            >
              <Camera className="w-3.5 h-3.5" />
              Buka Kamera
            </button>
          )}
        </div>
      </div>

      {/* Hidden file & fallback mobile camera inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileSelected}
        className="hidden"
      />
      <input
        ref={captureInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileSelected}
        className="hidden"
      />

      {error && (
        <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      {/* Live Camera Viewfinder */}
      {cameraActive && (
        <div className="rounded-xl overflow-hidden border border-zinc-300 dark:border-zinc-700 bg-zinc-950">
          <div className="relative aspect-video bg-zinc-950 flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-3 bg-zinc-900 border-t border-zinc-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => void startCamera(facingMode === 'environment' ? 'user' : 'environment')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-800 hover:bg-zinc-700 rounded-lg cursor-pointer"
            >
              <SwitchCamera className="w-3.5 h-3.5" />
              Putar Kamera
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Batal
              </button>
              <button
                type="button"
                onClick={handleCaptureFrame}
                className={`${BTN_PRIMARY} !py-1.5 !px-3 !text-xs`}
              >
                <Check className="w-3.5 h-3.5" />
                Ambil Foto
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview of Uploaded/Captured Photo */}
      {!cameraActive && value && (
        <div className="flex items-center gap-4 p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50">
          <img
            src={value}
            alt="Pratinjau foto lokasi pelanggan"
            className="w-24 h-20 object-cover rounded-lg border border-zinc-200 dark:border-zinc-700 shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
              Foto siap disimpan
            </div>
            <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
              Ukuran terkompresi ~{approxKb} KB (JPEG)
            </div>
            <div className="pt-1 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400 hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus Foto
              </button>
            </div>
          </div>
        </div>
      )}

      {!cameraActive && !value && (
        <div className="p-4 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-800/30 text-center">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Belum ada foto. Klik <strong>Unggah File</strong> atau <strong>Buka Kamera</strong> untuk memotret rumah atau perangkat ONT pelanggan (otomatis dikompresi).
          </p>
        </div>
      )}
    </div>
  );
}
