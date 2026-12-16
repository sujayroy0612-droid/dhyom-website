/**
 * Custom Next.js image loader that delegates transforms to Cloudinary.
 * Vercel's image optimization quota is bypassed entirely.
 * Local /public/ images are returned as-is (served by Vercel edge without transform).
 */
export default function cloudinaryLoader({ src, width, quality }) {
  if (!src || typeof src !== "string") return src;
  if (!src.includes("res.cloudinary.com") || !src.includes("/upload/")) return src;
  // Already has explicit transforms applied — leave untouched
  if (src.includes("/upload/c_")) return src;
  const q = quality ?? "auto";
  return src.replace("/upload/", `/upload/c_limit,w_${width},q_${q},f_auto/`);
}
