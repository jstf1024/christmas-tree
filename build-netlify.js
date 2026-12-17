/**
 * Build a private-photo Netlify bundle and a flat-root POSIX-slash ZIP for Netlify Drop.
 * Uses Node.js built-ins (pure JS ZIP writer with `/` paths, compatible with Netlify Drop).
 */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ROOT = __dirname;
const BUNDLE = path.join(ROOT, "netlify-bundle");
const ZIP = path.join(ROOT, "netlify-drop.zip");
const PRIVATE_PHOTOS = path.join(ROOT, "private-photos");
const PHOTOS_DIR = path.join(ROOT, "photos");
const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"]);
const UNSUPPORTED_IMAGE_EXTENSIONS = new Set([
  ".heic", ".heif", ".avif", ".tif", ".tiff", ".raw", ".dng", ".jxl",
]);
const STATIC_FILES = [
  "index.html",
  "styles.css",
  "app.js",
  "main.js",
  "audio.js",
  "air-write.js",
  "gesture-learn.js",
  "wish-text-3d.js",
  "recorder.js",
  "store.js",
  "preview.png",
  "hand_landmarker.task",
];
const STATIC_DIRS = ["vendor"];

function ensureDirectory(directory) {
  fs.mkdirSync(directory, { recursive: true });
}

function copyDirectory(source, destination) {
  ensureDirectory(destination);
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const sourcePath = path.join(source, entry.name);
    const destinationPath = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(sourcePath, destinationPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(sourcePath, destinationPath);
    }
  }
}

function collectPhotos(directory, excludePreview = false) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .filter((entry) => !(excludePreview && entry.name.toLowerCase() === "preview.png"))
    .map((entry) => {
      const sourcePath = path.join(directory, entry.name);
      const extension = path.extname(entry.name).toLowerCase();
      return { entry, sourcePath, extension, modifiedAt: fs.statSync(sourcePath).mtimeMs };
    })
    .filter((photo) => IMAGE_EXTENSIONS.has(photo.extension));
}

function findUnsupportedImages(directories) {
  const found = [];
  for (const directory of directories) {
    if (!fs.existsSync(directory)) continue;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const extension = path.extname(entry.name).toLowerCase();
      if (UNSUPPORTED_IMAGE_EXTENSIONS.has(extension)) {
        found.push(path.join(path.basename(directory), entry.name));
      }
    }
  }
  return found;
}

function displaySize(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

// 预计算标准 CRC-32 表并纯 Node 写入标准 POSIX 正斜杠（`/`）ZIP，避免 Windows Compress-Archive 写入 `\` 导致 Netlify Drop 拒收
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function collectBundleFiles(dir, prefix = "") {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name; // 强制使用正斜杠 `/`
    if (entry.isDirectory()) {
      out.push(...collectBundleFiles(abs, rel));
    } else if (entry.isFile()) {
      out.push({ abs, rel });
    }
  }
  return out;
}

function createZip() {
  const files = collectBundleFiles(BUNDLE);
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  const now = new Date();
  const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
  const dosDate = (((Math.max(now.getFullYear(), 1980) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

  for (const f of files) {
    const raw = fs.readFileSync(f.abs);
    const compressed = zlib.deflateRawSync(raw, { level: 6 });
    const useDeflate = compressed.length < raw.length;
    const payload = useDeflate ? compressed : raw;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(raw);
    const nameBuf = Buffer.from(f.rel, "utf8");

    // Local file header (30 bytes + filename)
    const lfh = Buffer.alloc(30 + nameBuf.length);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);        // version needed
    lfh.writeUInt16LE(0x0800, 6);    // UTF-8 flag
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(dosTime, 10);
    lfh.writeUInt16LE(dosDate, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(raw.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);
    nameBuf.copy(lfh, 30);

    // Central directory file header (46 bytes + filename)
    const cdfh = Buffer.alloc(46 + nameBuf.length);
    cdfh.writeUInt32LE(0x02014b50, 0);
    cdfh.writeUInt16LE(0x031e, 4);    // version made by: Unix (3) + ZIP 3.0 (30)
    cdfh.writeUInt16LE(20, 6);
    cdfh.writeUInt16LE(0x0800, 8);    // UTF-8 flag
    cdfh.writeUInt16LE(method, 10);
    cdfh.writeUInt16LE(dosTime, 12);
    cdfh.writeUInt16LE(dosDate, 14);
    cdfh.writeUInt32LE(crc, 16);
    cdfh.writeUInt32LE(payload.length, 20);
    cdfh.writeUInt32LE(raw.length, 24);
    cdfh.writeUInt16LE(nameBuf.length, 28);
    cdfh.writeUInt16LE(0, 30);
    cdfh.writeUInt16LE(0, 32);
    cdfh.writeUInt16LE(0, 34);
    cdfh.writeUInt16LE(0, 36);
    cdfh.writeUInt32LE((0o100644 << 16) >>> 0, 38); // Unix file permissions (unsigned)
    cdfh.writeUInt32LE(offset, 42);
    nameBuf.copy(cdfh, 46);

    localParts.push(lfh, payload);
    centralParts.push(cdfh);
    offset += lfh.length + payload.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.writeFileSync(ZIP, Buffer.concat([...localParts, centralDir, eocd]));
}

function build() {
  const unsupportedImages = findUnsupportedImages([ROOT, PRIVATE_PHOTOS, PHOTOS_DIR]);
  if (unsupportedImages.length) {
    console.log("检测到当前打包器不支持的图片格式，请先转换为 JPG 或 PNG：");
    for (const file of unsupportedImages) console.log(`  - ${file}`);
  }

  const photos = [
    ...collectPhotos(PRIVATE_PHOTOS),
    ...collectPhotos(PHOTOS_DIR),
    ...collectPhotos(ROOT, true),
  ].sort((a, b) => a.modifiedAt - b.modifiedAt);
  const allowEmptyPreview = process.argv.includes("--allow-empty-preview");

  if (photos.length === 0 && !allowEmptyPreview) {
    console.error("未找到可打包的用户照片。请把照片放进 christmas-tree 根目录或 christmas-tree\\private-photos\\ 文件夹后再运行。支持 PNG、JPG、JPEG、WEBP、GIF、BMP。");
    process.exitCode = 1;
    return;
  }

  fs.rmSync(BUNDLE, { recursive: true, force: true });
  fs.rmSync(ZIP, { force: true });
  ensureDirectory(BUNDLE);

  for (const file of STATIC_FILES) {
    const source = path.join(ROOT, file);
    if (fs.existsSync(source) && fs.statSync(source).isFile()) {
      fs.copyFileSync(source, path.join(BUNDLE, file));
    }
  }
  for (const directory of STATIC_DIRS) {
    const source = path.join(ROOT, directory);
    if (fs.existsSync(source) && fs.statSync(source).isDirectory()) {
      copyDirectory(source, path.join(BUNDLE, directory));
    }
  }

  const manifestPhotos = [];
  let totalPhotoBytes = 0;
  let largePhotoCount = 0;
  photos.forEach((photo, index) => {
    const fileName = `photo-${String(index + 1).padStart(2, "0")}${photo.extension}`;
    const destination = path.join(BUNDLE, "photos", fileName);
    ensureDirectory(path.dirname(destination));
    fs.copyFileSync(photo.sourcePath, destination);
    const size = fs.statSync(destination).size;
    totalPhotoBytes += size;
    if (size > 5 * 1024 * 1024) largePhotoCount++;

    const originalBaseName = path.basename(photo.entry.name, path.extname(photo.entry.name));
    const isLongHashOrWechat = /^[a-f0-9]{16,}$/i.test(originalBaseName) || /^微信图片_\d{8,}/.test(originalBaseName);
    manifestPhotos.push({
      url: `./photos/${fileName}`,
      name: isLongHashOrWechat ? "" : originalBaseName,
    });
  });

  if (photos.length === 0 && allowEmptyPreview) {
    manifestPhotos.push({ url: "./preview.png", name: "圣诞星愿" });
    console.log("内部自测模式：使用 preview.png 作为空照片预览项。");
  }

  fs.writeFileSync(
    path.join(BUNDLE, "photos.json"),
    `${JSON.stringify({ photos: manifestPhotos }, null, 2)}\n`,
    "utf8"
  );
  fs.writeFileSync(
    path.join(BUNDLE, "_headers"),
    "/vendor/*\n  Cache-Control: public, max-age=604800\n/hand_landmarker.task\n  Cache-Control: public, max-age=604800\n/photos.json\n  Cache-Control: no-store\n",
    "utf8"
  );

  console.log(`已收集 ${photos.length} 张照片，合计 ${displaySize(totalPhotoBytes)}。`);
  if (totalPhotoBytes > 50 * 1024 * 1024) {
    console.log("提示：照片总量较大，上传和首次加载可能需要较长时间。");
  }
  if (largePhotoCount) {
    console.log(`提示：有 ${largePhotoCount} 张照片超过 5 MB，可先压缩以加快上传和加载。`);
  }

  createZip();
  console.log("Netlify 打包完成：netlify-bundle\\ 与 netlify-drop.zip");
}

try {
  build();
} catch (error) {
  console.error(`打包失败：${error.message}`);
  process.exitCode = 1;
}