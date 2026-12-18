import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(here, "assets", "entry.png");
const outputPath = process.env.ENTRY_OUT || "/output/entry.png";

const MAX_BYTES = 1048576;
const EXPECTED_WIDTH = 1024;
const EXPECTED_HEIGHT = 1024;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function fail(message) {
  throw new Error(message);
}

function checkSignature(data) {
  if (data.length < PNG_SIGNATURE.length) {
    fail("entry image is too short to hold a PNG signature");
  }
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (data[i] !== PNG_SIGNATURE[i]) {
      fail("entry image does not start with the PNG signature");
    }
  }
}

function readChunkHeader(data, offset) {
  if (offset + 8 > data.length) {
    fail("truncated PNG chunk header at offset " + offset);
  }
  const length = data.readUInt32BE(offset);
  const type = data.toString("ascii", offset + 4, offset + 8);
  return { length, type };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data, start, end) {
  let crc = 0xffffffff;
  for (let i = start; i < end; i += 1) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function checkChunkCrc(data, offset, header) {
  const typeAndDataStart = offset + 4;
  const typeAndDataEnd = offset + 8 + header.length;
  const stored = data.readUInt32BE(typeAndDataEnd);
  const computed = crc32(data, typeAndDataStart, typeAndDataEnd);
  if (stored !== computed) {
    fail(
      "PNG chunk " + header.type + " at offset " + offset +
        " has a bad CRC (stored " + stored.toString(16) +
        ", computed " + computed.toString(16) + ")",
    );
  }
}

function validateImage(data) {
  checkSignature(data);
  if (data.length > MAX_BYTES) {
    fail("entry image is " + data.length + " bytes, over the 1048576 byte limit");
  }

  let offset = PNG_SIGNATURE.length;
  let sawIhdr = false;
  let sawIend = false;
  let sawIdat = false;
  let sawPlte = false;
  let idatEnded = false;
  let idatBytes = 0;
  let idatChunks = 0;
  let colorType = -1;
  let imageWidth = 0;
  let imageHeight = 0;

  const legalBitDepths = {
    0: [1, 2, 4, 8, 16],
    2: [8, 16],
    3: [1, 2, 4, 8],
    4: [8, 16],
    6: [8, 16],
  };

  while (offset < data.length) {
    const header = readChunkHeader(data, offset);
    const chunkEnd = offset + 8 + header.length + 4;
    if (chunkEnd > data.length) {
      fail("PNG chunk " + header.type + " runs past the end of the file");
    }
    checkChunkCrc(data, offset, header);

    if (!sawIhdr) {
      if (header.type !== "IHDR") {
        fail("first PNG chunk is " + header.type + ", expected IHDR");
      }
      if (header.length !== 13) {
        fail("IHDR chunk has length " + header.length + ", expected 13");
      }
      const width = data.readUInt32BE(offset + 8);
      const height = data.readUInt32BE(offset + 12);
      if (width !== EXPECTED_WIDTH || height !== EXPECTED_HEIGHT) {
        fail("entry image is " + width + "x" + height + ", expected 1024x1024");
      }
      const bitDepth = data[offset + 16];
      colorType = data[offset + 17];
      const compression = data[offset + 18];
      const filter = data[offset + 19];
      const interlace = data[offset + 20];
      const depths = legalBitDepths[colorType];
      if (!depths) {
        fail("IHDR color type " + colorType + " is not a PNG color type");
      }
      if (!depths.includes(bitDepth)) {
        fail(
          "IHDR bit depth " + bitDepth +
            " is not legal for color type " + colorType,
        );
      }
      if (compression !== 0) {
        fail("IHDR compression method " + compression + " is not 0 (deflate)");
      }
      if (filter !== 0) {
        fail("IHDR filter method " + filter + " is not 0 (adaptive)");
      }
      if (interlace !== 0 && interlace !== 1) {
        fail("IHDR interlace method " + interlace + " is not 0 or 1");
      }
      imageWidth = width;
      imageHeight = height;
      sawIhdr = true;
    } else if (header.type === "IHDR") {
      fail("entry image has a second IHDR chunk at offset " + offset);
    }

    if (header.type === "PLTE") {
      if (sawPlte) {
        fail("entry image has a second PLTE chunk at offset " + offset);
      }
      if (sawIdat) {
        fail("PLTE chunk appears after IDAT at offset " + offset);
      }
      if (header.length === 0 || header.length % 3 !== 0) {
        fail("PLTE chunk length " + header.length + " is not a multiple of 3");
      }
      if (header.length > 768) {
        fail("PLTE chunk holds " + header.length / 3 + " entries, over 256");
      }
      sawPlte = true;
    }

    if (header.type === "IDAT") {
      if (colorType === 3 && !sawPlte) {
        fail("palette image reaches IDAT without a PLTE chunk");
      }
      if (idatEnded) {
        fail(
          "IDAT chunk at offset " + offset +
            " follows a non-IDAT chunk; IDAT chunks must be consecutive",
        );
      }
      if (header.length === 0) {
        fail("IDAT chunk at offset " + offset + " is empty");
      }
      sawIdat = true;
      idatBytes += header.length;
      idatChunks += 1;
    } else if (sawIdat && header.type !== "IEND") {
      idatEnded = true;
    }

    offset = chunkEnd;

    if (header.type === "IEND") {
      if (header.length !== 0) {
        fail("IEND chunk has length " + header.length + ", expected 0");
      }
      sawIend = true;
      if (offset !== data.length) {
        fail(
          "entry image has " + (data.length - offset) +
            " trailing byte(s) after IEND",
        );
      }
      break;
    }
  }

  if (!sawIhdr) {
    fail("entry image has no IHDR chunk");
  }
  if (!sawIdat) {
    fail("entry image has no IDAT chunk");
  }
  if (idatChunks === 0 || idatBytes === 0) {
    fail("entry image carries no IDAT payload");
  }
  if (!sawIend) {
    fail("entry image has no IEND chunk");
  }
  if (imageWidth !== EXPECTED_WIDTH || imageHeight !== EXPECTED_HEIGHT) {
    fail("entry image dimensions were not confirmed as 1024x1024");
  }
}

const image = fs.readFileSync(sourcePath);
validateImage(image);

const outputDir = path.dirname(outputPath);
fs.mkdirSync(outputDir, { recursive: true });

// Write to a sibling temp file, flush it, then rename over the target so a
// crash mid-write can never leave a truncated entry image behind.
const tempPath = path.join(
  outputDir,
  ".entry.png.tmp-" + process.pid + "-" + Date.now(),
);
try {
  const fd = fs.openSync(tempPath, "w", 0o644);
  try {
    fs.writeSync(fd, image, 0, image.length, 0);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.chmodSync(tempPath, 0o644);
  fs.renameSync(tempPath, outputPath);
  // Flush the directory entry too, so the renamed file survives a crash
  // rather than only its contents being durable.
  const dirFd = fs.openSync(outputDir, "r");
  try {
    fs.fsyncSync(dirFd);
  } finally {
    fs.closeSync(dirFd);
  }
  if (fs.existsSync(tempPath)) {
    fail("temp file " + tempPath + " still exists after rename");
  }
} catch (error) {
  try {
    fs.unlinkSync(tempPath);
  } catch {
    // Temp file may not exist if the failure happened before creation.
  }
  throw error;
}

const landed = fs.statSync(outputPath);
if (landed.size !== image.length) {
  fail(
    "written output is " + landed.size + " bytes, source is " +
      image.length + " bytes",
  );
}
const written = fs.readFileSync(outputPath);
if (!written.equals(image)) {
  fail("written output does not match the source image");
}
// Re-run the full structural validation on the bytes that actually landed,
// so the file the scorer reads is proven valid, not just identical.
validateImage(written);
const mode = fs.statSync(outputPath).mode & 0o777;
if (mode !== 0o644) {
  fail("output mode is " + mode.toString(8) + ", expected 644");
}

console.log("entry image written to " + outputPath + " (" + image.length + " bytes)");
