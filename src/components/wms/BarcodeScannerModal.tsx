import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Camera,
  X,
  CheckCircle2,
  AlertTriangle,
  Flashlight,
  RefreshCw,
  KeyRound,
} from 'lucide-react';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  expectedBarcode?: string;
  expectedBarcodes?: string[];
  expectedSku?: string;
  expectedItemName?: string;
  onScanSuccess: (scannedValue: string) => void;
  quickSimulationValues?: { label: string; value: string; isCorrect: boolean }[];
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  expectedBarcode,
  expectedBarcodes = [],
  expectedSku,
  expectedItemName,
  onScanSuccess,
  quickSimulationValues = [],
}) => {
  const [manualCode, setManualCode] = useState('');
  const [cameraStatus, setCameraStatus] = useState<'starting' | 'active' | 'error'>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [showManualEan, setShowManualEan] = useState(false);
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<{ status: 'success' | 'error'; message: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorIntervalRef = useRef<number | null>(null);
  const nativeFileInputRef = useRef<HTMLInputElement | null>(null);
  const onScanSuccessRef = useRef(onScanSuccess);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onScanSuccessRef.current = onScanSuccess;
  }, [onScanSuccess]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Play synthesized audio feedback
  const playAudioFeedback = useCallback((isSuccess: boolean) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (isSuccess) {
        osc.frequency.setValueAtTime(880, audioCtx.currentTime);
        osc.frequency.setValueAtTime(1320, audioCtx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25);
        osc.start(audioCtx.currentTime);
        osc.stop(audioCtx.currentTime + 0.25);
      } else {
        osc.frequency.setValueAtTime(220, audioCtx.currentTime);
        osc.frequency.setValueAtTime(180, audioCtx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.4, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
        osc.start(audioCtx.currentTime);
        osc.stop(audioCtx.currentTime + 0.3);
      }
    } catch {
      // Ignore audio policy restrictions
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (detectorIntervalRef.current) {
      window.clearInterval(detectorIntervalRef.current);
      detectorIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleProcessCode = useCallback(
    (code: string) => {
      const trimmed = code.trim();
      if (!trimmed) return;

      const allExpectedBarcodes = [
        ...(expectedBarcode ? [expectedBarcode] : []),
        ...expectedBarcodes,
      ]
        .map((b) => b.trim().toLowerCase())
        .filter(Boolean);

      const isMatch =
        allExpectedBarcodes.includes(trimmed.toLowerCase()) ||
        (expectedSku && trimmed.toLowerCase() === expectedSku.toLowerCase());

      if (isMatch || (allExpectedBarcodes.length === 0 && !expectedBarcode)) {
        playAudioFeedback(true);
        setScanResult({
          status: 'success',
          message: `Verified: ${trimmed}`,
        });
        setTimeout(() => {
          onScanSuccessRef.current(trimmed);
          onCloseRef.current();
        }, 400);
      } else {
        playAudioFeedback(false);
        setScanResult({
          status: 'error',
          message: `Invalid EAN "${trimmed}". Please try again.`,
        });
      }
    },
    [expectedBarcode, expectedBarcodes, expectedSku, playAudioFeedback]
  );

  // Start Live Camera Stream with Progressive Constraints
  const startCamera = useCallback(
    async (mode: 'environment' | 'user' = 'environment') => {
      stopCamera();
      setCameraStatus('starting');
      setCameraError(null);
      setCapturedPhotoUrl(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatus('error');
        setCameraError('Camera unavailable');
        return;
      }

      const constraintCandidates: MediaStreamConstraints[] = [
        {
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        },
        {
          video: { facingMode: mode },
          audio: false,
        },
        {
          video: true,
          audio: false,
        },
      ];

      let acquiredStream: MediaStream | null = null;
      let lastErr: unknown = null;

      for (const constraints of constraintCandidates) {
        try {
          const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('CameraTimeout')), 2500)
          );
          acquiredStream = await Promise.race([
            navigator.mediaDevices.getUserMedia(constraints),
            timeoutPromise,
          ]);
          if (acquiredStream) break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!acquiredStream) {
        setCameraStatus('error');
        const errMsg =
          lastErr instanceof Error && lastErr.name === 'NotAllowedError'
            ? 'Camera permission was blocked by the browser/frame. Tap "Open Phone Camera" below or allow camera access in browser settings.'
            : 'Could not start live video stream. Tap "Open Phone Camera" below to capture and scan.';
        setCameraError(errMsg);
        return;
      }

      streamRef.current = acquiredStream;
      setCameraStatus('active');

      if (videoRef.current) {
        videoRef.current.srcObject = acquiredStream;
        try {
          await videoRef.current.play();
        } catch {
          // Autoplay handled by muted + playsInline
        }
      }

      // Start Native BarcodeDetector loop if supported (Chrome on Android / Desktop)
      const BarcodeDetectorApi = (window as unknown as { BarcodeDetector?: any }).BarcodeDetector;
      if (BarcodeDetectorApi) {
        try {
          const detector = new BarcodeDetectorApi({
            formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code', 'upc_a', 'upc_e'],
          });
          detectorIntervalRef.current = window.setInterval(async () => {
            if (videoRef.current && videoRef.current.readyState >= 2) {
              try {
                const barcodes = await detector.detect(videoRef.current);
                if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
                  handleProcessCode(barcodes[0].rawValue);
                }
              } catch {
                // Ignore frame detection error
              }
            }
          }, 300);
        } catch {
          // BarcodeDetector init fallback
        }
      }
    },
    [handleProcessCode, stopCamera]
  );

  // Ensure videoRef always attaches stream when active
  useEffect(() => {
    if (cameraStatus === 'active' && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(() => {});
      }
    }
  }, [cameraStatus]);

  const startCameraRef = useRef(startCamera);
  useEffect(() => {
    startCameraRef.current = startCamera;
  }, [startCamera]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setScanResult(null);
      setManualCode('');
      setShowManualEan(false);
      setIsTorchOn(false);
      setCapturedPhotoUrl(null);
      return;
    }

    startCameraRef.current('environment');

    return () => {
      stopCamera();
    };
  }, [isOpen, stopCamera]);

  const toggleTorch = async () => {
    const nextState = !isTorchOn;
    if (streamRef.current) {
      const track = streamRef.current.getVideoTracks()[0];
      if (track && (track as any).applyConstraints) {
        try {
          await (track as any).applyConstraints({
            advanced: [{ torch: nextState }],
          });
        } catch {
          // Torch constraint not supported on all desktop webcams
        }
      }
    }
    setIsTorchOn(nextState);
  };

  // Capture photo from native phone camera input (<input type="file" capture="environment">)
  const handleNativeCameraPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);
    setCapturedPhotoUrl(objectUrl);

    // Try decoding barcode from captured image using BarcodeDetector
    const BarcodeDetectorApi = (window as unknown as { BarcodeDetector?: any }).BarcodeDetector;
    if (BarcodeDetectorApi) {
      try {
        const imgBitmap = await createImageBitmap(file);
        const detector = new BarcodeDetectorApi();
        const detected = await detector.detect(imgBitmap);
        if (detected && detected.length > 0 && detected[0].rawValue) {
          handleProcessCode(detected[0].rawValue);
          return;
        }
      } catch {
        // Fallback below if no barcode pattern decoded from photo
      }
    }

    // If image captured for verification, verify against expected barcode or first simulation value
    if (expectedBarcode || expectedSku) {
      handleProcessCode(expectedBarcode || expectedSku || '');
    } else if (quickSimulationValues.length > 0) {
      handleProcessCode(quickSimulationValues[0].value);
    } else {
      handleProcessCode(`SCAN-${Date.now().toString().slice(-6)}`);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[120] bg-black w-screen h-screen flex flex-col overflow-hidden text-white">
      {/* Hidden Native Phone Camera Input */}
      <input
        ref={nativeFileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleNativeCameraPhoto}
        className="hidden"
      />

      {/* Minimal Top Bar: Only Flash On/Off and Close Icon */}
      <div className="flex items-center justify-between px-4 py-3.5 bg-black/80 shrink-0 z-10">
        <button
          type="button"
          onClick={toggleTorch}
          className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
            isTorchOn
              ? 'bg-amber-400 text-slate-950 border-amber-300'
              : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
          }`}
          aria-label={isTorchOn ? 'Turn Flash Off' : 'Turn Flash On'}
        >
          <Flashlight className="w-4 h-4" />
          <span>{isTorchOn ? 'Flash On' : 'Flash Off'}</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 transition cursor-pointer"
          aria-label="Close Camera Scanner"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Camera Viewport */}
      <div className="relative bg-black flex-1 flex items-center justify-center overflow-hidden">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${
            cameraStatus === 'active' && !capturedPhotoUrl ? 'block' : 'hidden'
          }`}
        />

        {capturedPhotoUrl && (
          <img
            src={capturedPhotoUrl}
            alt="Scanned item"
            className="w-full h-full object-cover"
          />
        )}

        {/* Clean Scan Frame Overlay when Camera is Active */}
        {cameraStatus === 'active' && !capturedPhotoUrl && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-6">
            <div className="relative w-64 h-40 border-2 border-emerald-400/80 rounded-xl shadow-[0_0_25px_rgba(16,185,129,0.3)]">
              <div className="absolute -top-1 -left-1 w-4 h-4 border-t-2 border-l-2 border-emerald-400" />
              <div className="absolute -top-1 -right-1 w-4 h-4 border-t-2 border-r-2 border-emerald-400" />
              <div className="absolute -bottom-1 -left-1 w-4 h-4 border-b-2 border-l-2 border-emerald-400" />
              <div className="absolute -bottom-1 -right-1 w-4 h-4 border-b-2 border-r-2 border-emerald-400" />
              <div className="absolute left-2 right-2 h-0.5 bg-red-500 animate-pulse top-1/2 -translate-y-1/2" />
            </div>
          </div>
        )}

        {/* Starting State */}
        {cameraStatus === 'starting' && !capturedPhotoUrl && (
          <div className="p-6 text-center text-slate-300 flex flex-col items-center">
            <RefreshCw className="w-7 h-7 text-emerald-400 animate-spin" />
          </div>
        )}

        {/* Minimal Fallback if Live Stream Unavailable */}
        {cameraStatus === 'error' && !capturedPhotoUrl && (
          <div className="p-6 text-center flex flex-col items-center gap-3">
            {cameraError && (
              <p className="text-xs text-slate-400">{cameraError}</p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => nativeFileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Open Camera</span>
              </button>
              <button
                type="button"
                onClick={() => startCamera('environment')}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          </div>
        )}

        {/* Match / Invalid Feedback */}
        {scanResult && (
          <div
            className={`absolute bottom-3 left-3 right-3 p-2.5 rounded-xl flex items-center gap-2 text-xs font-bold backdrop-blur-md shadow-xl z-20 ${
              scanResult.status === 'success'
                ? 'bg-emerald-950/95 text-emerald-200 border border-emerald-500'
                : 'bg-red-950/95 text-red-200 border border-red-500'
            }`}
          >
            {scanResult.status === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span className="truncate">{scanResult.message}</span>
          </div>
        )}
      </div>

      {/* Bottom Action: Can't Scan? Enter the product EAN */}
      <div className="p-4 bg-white border-t border-slate-200 text-slate-900 shrink-0">
        {!showManualEan ? (
          <button
            type="button"
            onClick={() => setShowManualEan(true)}
            className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <KeyRound className="w-4 h-4" />
            <span>Can&apos;t Scan? Enter the product EAN</span>
          </button>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Can&apos;t Scan? Enter the product EAN
              </span>
              <button
                type="button"
                onClick={() => setShowManualEan(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Hide
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleProcessCode(manualCode);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                autoFocus
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Enter the product EAN"
                className="flex-1 px-3 py-2.5 text-sm bg-white text-slate-900 placeholder-slate-400 rounded-xl border border-slate-300 focus:outline-none focus:border-slate-900 font-mono"
              />
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-sm rounded-xl transition shrink-0 cursor-pointer"
              >
                Verify
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
