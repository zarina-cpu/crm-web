import { describe, expect, it } from "vitest";
import { sniffImage } from "@/features/office/image";

const pad = (head: number[]) => Buffer.concat([Buffer.from(head), Buffer.alloc(20)]);

describe("sniffImage", () => {
  it("узнаёт PNG, JPEG и WebP по первым байтам", () => {
    expect(sniffImage(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffImage(pad([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(
      sniffImage(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.alloc(8)])),
    ).toBe("image/webp");
  });
  it("отклоняет SVG, HTML, пустые и чужие файлы (даже если названы .png)", () => {
    expect(
      sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')),
    ).toBeNull();
    expect(sniffImage(Buffer.from("<html><body>hi</body></html>"))).toBeNull();
    expect(sniffImage(Buffer.alloc(0))).toBeNull();
    expect(sniffImage(Buffer.from("GIF89a......................"))).toBeNull();
  });
});
