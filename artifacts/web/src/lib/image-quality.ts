/**
 * FIX-02 (camera remediation): cheap picture-quality indicators from a small grey copy of the camera picture.
 *
 * What they can and cannot say: mean brightness and contrast are reliable for "too dark" and "washed out / foggy";
 * a bright border around a darker middle suggests backlight; low high-frequency energy ("soft picture") can come from a
 * smudged lens, motion blur, focus, or low light alike, and these cannot be told apart from the picture. So the only
 * message is practical ("picture looks soft: wipe the lens, keep the phone still"), shown as advice, never a block.
 * Thresholds are engineering defaults checked on development pictures (sharp vs blurred copies), not validated.
 */

export interface QualityReport {
  brightness: number; // 0..255
  contrast: number; // standard deviation of brightness
  /** Mean absolute Laplacian relative to contrast (dimensionless); lower = softer. */
  sharpness: number;
  backlit: boolean;
  dark: boolean;
  lowContrast: boolean;
  soft: boolean;
}

/**
 * Calibrated on development frames at 160 x 120 (test-fixtures/quality): sharpness 0.42 / 0.37 / 0.18 for sharp
 * squat / dance / close-up-hand frames, 0.18 / 0.10 / 0.06 after Gaussian blur sigma 4 / 8 / 8 px; contrast 46-48 normal,
 * 20 hazy (squat, dance), 13 hazy close-up. Scene content changes sharpness as much as blur does, so the soft threshold
 * is conservative (heavy blur only): mild smudges are missed rather than nagging every user.
 */
export const QUALITY = { dark: 45, lowContrast: 22, soft: 0.1, backlitDiff: 60, backlitEdge: 175 } as const;
/** Sample size the indicators are calibrated for. */
export const QUALITY_W = 160, QUALITY_H = 120;

/** `grey`: w*h brightness values 0..255 (row-major). */
export function assessQuality(grey: ArrayLike<number>, w: number, h: number): QualityReport {
  const n = w * h;
  let sum = 0, sum2 = 0, mid = 0, nMid = 0, edge = 0, nEdge = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = grey[y * w + x]!;
      sum += v;
      sum2 += v * v;
      const inMid = x >= w * 0.3 && x < w * 0.7 && y >= h * 0.25 && y < h * 0.75;
      if (inMid) (mid += v), nMid++;
      else (edge += v), nEdge++;
    }
  const mean = sum / n;
  const sd = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  let lap = 0, nl = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      lap += Math.abs(4 * grey[i]! - grey[i - 1]! - grey[i + 1]! - grey[i - w]! - grey[i + w]!);
      nl++;
    }
  const sharpness = sd > 1 ? lap / nl / sd : 0;
  const edgeMean = edge / Math.max(1, nEdge), midMean = mid / Math.max(1, nMid);
  return {
    brightness: mean,
    contrast: sd,
    sharpness,
    dark: mean < QUALITY.dark,
    lowContrast: sd < QUALITY.lowContrast && mean >= QUALITY.dark,
    soft: sd >= QUALITY.lowContrast && sharpness < QUALITY.soft,
    backlit: edgeMean - midMean > QUALITY.backlitDiff && edgeMean > QUALITY.backlitEdge,
  };
}

/** RGBA pixels to brightness. */
export function greyOf(rgba: ArrayLike<number>, w: number, h: number): Float32Array {
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!;
  return g;
}

/** One advice line for the worst problem (or null). Advice only. */
export function qualityAdvice(q: QualityReport): { en: string; hi: string } | null {
  if (q.dark) return { en: "A little dark: turn on a light or face a window.", hi: "थोड़ा अंधेरा है: लाइट जलाइए या खिड़की की ओर मुँह कीजिए।" };
  if (q.backlit) return { en: "Bright light behind you: turn so the window is beside you.", hi: "पीछे तेज़ रोशनी है: ऐसे मुड़िए कि खिड़की बगल में रहे।" };
  if (q.lowContrast) return { en: "Picture looks foggy: wipe the camera lens.", hi: "तस्वीर धुंधली है: कैमरे का लेंस पोंछिए।" };
  if (q.soft) return { en: "Picture looks soft: wipe the lens and keep the phone still.", hi: "तस्वीर साफ़ नहीं है: लेंस पोंछिए और फ़ोन स्थिर रखिए।" };
  return null;
}
