import React, { useEffect, useRef } from 'react';
import { RefreshCw, Keyboard, AlertCircle } from 'lucide-react';

// Exclude visually ambiguous characters (0, O, o, 1, I, l) so human-written text is clearly readable
const CAPTCHA_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';

export function generateCaptchaCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CAPTCHA_CHARS.charAt(Math.floor(Math.random() * CAPTCHA_CHARS.length));
  }
  return code;
}

export function validateCaptchaInput(input: string, expected: string): boolean {
  const cleanInput = input.trim().replace(/\s+/g, '');
  const cleanExpected = expected.trim().replace(/\s+/g, '');
  if (!cleanInput || !cleanExpected) return false;
  return cleanInput.toLowerCase() === cleanExpected.toLowerCase();
}

interface HandwrittenCaptchaProps {
  captchaCode: string;
  value: string;
  onChange: (val: string) => void;
  onRefresh: () => void;
  error?: string | null;
  disabled?: boolean;
  label?: string;
}

export const HandwrittenCaptcha: React.FC<HandwrittenCaptchaProps> = ({
  captchaCode,
  value,
  onChange,
  onRefresh,
  error,
  disabled = false,
  label = 'Human Verification (Type the handwritten text & numbers)',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    // 1. Textured cream paper background
    ctx.clearRect(0, 0, width, height);
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#fdfbf7');
    bgGrad.addColorStop(0.5, '#f8f5ec');
    bgGrad.addColorStop(1, '#f3efe4');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle notebook rule lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    for (let y = 14; y < height; y += 14) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Light ink interference curves behind text
    const curveColors = [
      'rgba(30, 58, 138, 0.16)',
      'rgba(51, 65, 85, 0.15)',
      'rgba(71, 85, 105, 0.14)',
    ];
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = curveColors[i % curveColors.length];
      ctx.lineWidth = 1 + Math.random() * 1.1;
      ctx.beginPath();
      ctx.moveTo(Math.random() * 25, Math.random() * height);
      ctx.bezierCurveTo(
        width * 0.3 + Math.random() * 25,
        Math.random() * height,
        width * 0.65 - Math.random() * 25,
        Math.random() * height,
        width - Math.random() * 20,
        Math.random() * height
      );
      ctx.stroke();
    }

    // 2. Render each character with human-handwritten slant, jitter, and ink tones
    const chars = captchaCode.split('');
    const paddingX = 24;
    const usableWidth = width - paddingX * 2;
    const stepX = usableWidth / Math.max(chars.length, 1);

    const inkPalette = ['#0f172a', '#1e3a8a', '#1e293b', '#172554', '#0f2942'];
    const fontFamilies = [
      '"Segoe Script", "Bradley Hand", "Comic Sans MS", cursive',
      '"Bradley Hand", "Segoe Script", "Lucida Handwriting", cursive',
      '"Comic Sans MS", "Segoe Script", cursive',
    ];

    chars.forEach((ch, idx) => {
      const fontSize = 27 + Math.floor(Math.random() * 7);
      const x = paddingX + idx * stepX + stepX * 0.5 + (Math.random() * 6 - 3);
      const y = height * 0.56 + (Math.random() * 12 - 6);
      const angle = (Math.random() * 28 - 14) * (Math.PI / 180);

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      // Slight italic handwriting skew
      ctx.transform(1, (Math.random() * 0.1 - 0.05), -0.18 + Math.random() * 0.08, 1, 0, 0);

      ctx.font = `italic 700 ${fontSize}px ${fontFamilies[idx % fontFamilies.length]}`;
      ctx.fillStyle = inkPalette[idx % inkPalette.length];
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Pen-pressure ink stroke + fill
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.fillText(ch, 0, 0);
      ctx.strokeText(ch, 0.4, 0.4);
      ctx.restore();
    });

    // 3. Light pen-speckle dots and one delicate top wave
    for (let d = 0; d < 36; d++) {
      ctx.fillStyle = `rgba(30, 41, 59, ${0.12 + Math.random() * 0.18})`;
      ctx.beginPath();
      ctx.arc(
        Math.random() * width,
        Math.random() * height,
        0.7 + Math.random() * 1.1,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(30, 58, 138, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(10, height * (0.35 + Math.random() * 0.3));
    ctx.quadraticCurveTo(
      width * 0.5,
      height * (0.2 + Math.random() * 0.6),
      width - 10,
      height * (0.35 + Math.random() * 0.3)
    );
    ctx.stroke();
  }, [captchaCode]);

  return (
    <div className="space-y-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200/90">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
          <Keyboard className="w-3.5 h-3.5 text-slate-600" />
          <span>{label}</span>
        </label>
        <button
          type="button"
          onClick={onRefresh}
          disabled={disabled}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:text-blue-800 bg-white px-2 py-1 rounded-lg border border-slate-200 hover:border-blue-300 transition cursor-pointer disabled:opacity-50"
          title="Generate a new handwritten code"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Handwritten Canvas Box */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div
          className="rounded-xl border border-slate-300 bg-[#faf7f0] overflow-hidden shadow-inner flex items-center justify-center shrink-0 select-none"
          onContextMenu={(e) => e.preventDefault()}
        >
          <canvas
            ref={canvasRef}
            width={230}
            height={68}
            className="block w-full sm:w-[230px] h-[68px] select-none pointer-events-none"
            aria-label="Handwritten security verification code"
          />
        </div>

        <div className="flex-1 min-w-0">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={10}
            placeholder="Type characters shown"
            className={`w-full px-3 py-2.5 text-sm font-mono font-bold tracking-widest bg-white border rounded-xl text-slate-900 focus:outline-none focus:ring-2 transition ${
              error
                ? 'border-rose-400 focus:ring-rose-500/30 focus:border-rose-500'
                : 'border-slate-300 focus:ring-slate-900/20 focus:border-slate-900'
            }`}
            required
          />
          <p className="text-[10px] text-slate-500 mt-1">
            Enter the handwritten letters &amp; numbers using your keyboard.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-2">
          <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
