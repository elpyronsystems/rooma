const { detectFileType } = require("../src/utils/fileSignature");

const pad = (b) => Buffer.concat([b, Buffer.alloc(32, 0)]);

describe("file signature detection (protects against MIME spoofing)", () => {
  it.each([
    ["png", pad(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png"],
    ["jpeg", pad(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg"],
    ["webp", pad(Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1")), "image/webp"],
    ["pdf", pad(Buffer.from("%PDF-1.7\n")), "application/pdf"],
    ["mp4", pad(Buffer.from("\0\0\0\x18ftypisom", "latin1")), "video/mp4"],
    ["mov", pad(Buffer.from("\0\0\0\x14ftypqt  ", "latin1")), "video/quicktime"],
  ])("identifies a real %s from its bytes", (_name, buf, mime) => {
    expect(detectFileType(buf).mime).toBe(mime);
  });

  it("rejects plain text pretending to be an image", () => {
    expect(detectFileType(Buffer.from("this is just plain text pretending to be a jpg"))).toBeNull();
  });

  it("rejects other formats (e.g. a Windows executable) and tiny buffers", () => {
    expect(detectFileType(pad(Buffer.from("MZ\x90\0", "latin1")))).toBeNull();
    expect(detectFileType(Buffer.from([0xff, 0xd8]))).toBeNull();
  });

  it("rejects an ftyp box with an unknown brand", () => {
    expect(detectFileType(pad(Buffer.from("\0\0\0\x18ftypheic", "latin1")))).toBeNull();
  });
});
