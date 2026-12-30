// Prepare a local video folder for Izdosh's private HLS uploader.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const ffmpeg = require("@ffmpeg-installer/ffmpeg").path;
const [input, output] = process.argv.slice(2);
if (!input || !output || !fs.statSync(input, { throwIfNoEntry: false })?.isFile()) {
  console.error("Foydalanish: npm run prepare-lesson-video -- <video-fayl> <yangi-papka>");
  process.exit(1);
}
const destination = path.resolve(output);
if (fs.existsSync(destination)) {
  console.error("Natija papkasi allaqachon mavjud. Yangi papka nomini tanlang.");
  process.exit(1);
}
fs.mkdirSync(destination);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "izdosh-hls-"));
try {
  const keyPath = path.join(destination, "key.bin");
  fs.writeFileSync(keyPath, crypto.randomBytes(16));
  const keyInfo = path.join(temp, "keyinfo");
  fs.writeFileSync(keyInfo, "key.bin\n" + keyPath.replace(/\\/g, "/") + "\n");
  execFileSync(ffmpeg, [
    "-hide_banner", "-i", path.resolve(input), "-map", "0:v:0", "-map", "0:a:0?",
    "-vf", "scale=w='trunc(min(1280,iw)/2)*2':h=-2",
    "-c:v", "libx264", "-preset", "fast", "-crf", "23", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "128k", "-force_key_frames", "expr:gte(t,n_forced*6)",
    "-f", "hls", "-hls_time", "6", "-hls_playlist_type", "vod",
    "-hls_key_info_file", keyInfo, "-hls_segment_filename", path.join(destination, "seg_%05d.ts"),
    path.join(destination, "index.m3u8"),
  ], { stdio: "inherit", windowsHide: true });
  console.log("\nTayyor papka:", destination);
  console.log("Izdosh adminida darsni oching va HLS papkasini yuklang.");
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
