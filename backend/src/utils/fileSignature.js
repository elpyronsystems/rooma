// Identifies an uploaded file from its first bytes ("magic numbers"),
// never from the name or the Content-Type the client sent. Only the six
// formats Rooma accepts are recognised; anything else returns null and is
// rejected. Written in-house instead of using the file-type package so
// there is no general-purpose parser for attackers to feed malformed
// files to (file-type had an infinite-loop bug on crafted input).

const MP4_BRANDS = new Set(["isom", "iso2", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "M4V ", "M4VP", "dash", "MSNV", "NDAS", "f4v ", "mmp4"]);

function ascii(buf, start, end) {
  return buf.subarray(start, end).toString("latin1");
}

function detectFileType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;

  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: "image/png", ext: "png" };
  }
  if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 12) === "WEBP") {
    return { mime: "image/webp", ext: "webp" };
  }
  if (ascii(buf, 0, 5) === "%PDF-") {
    return { mime: "application/pdf", ext: "pdf" };
  }
  if (ascii(buf, 4, 8) === "ftyp") {
    const brand = ascii(buf, 8, 12);
    if (brand === "qt  ") return { mime: "video/quicktime", ext: "mov" };
    if (MP4_BRANDS.has(brand)) return { mime: "video/mp4", ext: "mp4" };
  }
  return null;
}

module.exports = { detectFileType };
