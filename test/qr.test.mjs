/* P3 QR contract: the same qrcode-generator dependency emitted by the browser
   is rendered to a real PNG and decoded back by jsQR. */

import test from "node:test";
import assert from "node:assert/strict";
import qrcode from "qrcode-generator";
import jsQR from "jsqr";
import { PNG } from "pngjs";

function qrPng(url) {
  const code = qrcode(0, "M");
  code.addData(url);
  code.make();
  const count = code.getModuleCount();
  const scale = 8;
  const quiet = 4;
  const size = (count + quiet * 2) * scale;
  const png = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const row = Math.floor(y / scale) - quiet;
      const column = Math.floor(x / scale) - quiet;
      const dark =
        row >= 0 && row < count && column >= 0 && column < count
          ? code.isDark(row, column)
          : false;
      const value = dark ? 0 : 255;
      const offset = (y * size + x) * 4;
      png.data[offset] = value;
      png.data[offset + 1] = value;
      png.data[offset + 2] = value;
      png.data[offset + 3] = 255;
    }
  }
  return { png, size };
}

test("qrcode-generator produces a real PNG that decodes to the share URL", () => {
  const url = "http://127.0.0.1:18766/#/share/AbCdEf0123456789";
  const { png, size } = qrPng(url);
  assert.ok(png.data.length > 0);
  const decoded = jsQR(new Uint8ClampedArray(png.data), size, size);
  assert.ok(decoded, "jsQR should find a QR code");
  assert.equal(decoded.data, url);
  assert.equal(png.width, png.height);
  const pngBytes = PNG.sync.write(png);
  assert.match(pngBytes.subarray(0, 8).toString("hex"), /^89504e47/);
});
