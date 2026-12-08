import QRCode from "qrcode";
import type { BarcodeFormat } from "@/lib/ekonomka/types";
import { useT } from "@/lib/ekonomka/i18n";

const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
const R = L.map((code) =>
  code
    .split("")
    .map((bit) => (bit === "0" ? "1" : "0"))
    .join(""),
);
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

const CODE128 = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232",
];

const CODE39: Record<string, string> = {
  "0": "nnnwwnwnn", "1": "wnnwnnnnw", "2": "nnwwnnnnw", "3": "wnwwnnnnn", "4": "nnnwwnnnw",
  "5": "wnnwwnnnn", "6": "nnwwwnnnn", "7": "nnnwnnwnw", "8": "wnnwnnwnn", "9": "nnwwnnwnn",
  A: "wnnnnwnnw", B: "nnwnnwnnw", C: "wnwnnwnnn", D: "nnnnwwnnw", E: "wnnnwwnnn",
  F: "nnwnwwnnn", G: "nnnnnwwnw", H: "wnnnnwwnn", I: "nnwnnwwnn", J: "nnnnwwwnn",
  K: "wnnnnnnww", L: "nnwnnnnww", M: "wnwnnnnwn", N: "nnnnwnnww", O: "wnnnwnnwn",
  P: "nnwnwnnwn", Q: "nnnnnnwww", R: "wnnnnnwwn", S: "nnwnnnwwn", T: "nnnnwnwwn",
  U: "wwnnnnnnw", V: "nwwnnnnnw", W: "wwwnnnnnn", X: "nwnnwnnnw", Y: "wwnnwnnnn",
  Z: "nwwnwnnnn", "-": "nwnnnnwnw", ".": "wwnnnnwnn", " ": "nwwnnnwnn", $: "nwnwnwnnn",
  "/": "nwnwnnnwn", "+": "nwnnnwnwn", "%": "nnnwnwnwn", "*": "nwnnwnwnn",
};

function checksum13(body12: string) {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(body12[i]) * (i % 2 === 0 ? 1 : 3);
  return String((10 - (sum % 10)) % 10);
}

function checksum8(body7: string) {
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += Number(body7[i]) * (i % 2 === 0 ? 3 : 1);
  return String((10 - (sum % 10)) % 10);
}

export function displayCode(format: BarcodeFormat, value: string) {
  const digits = value.replace(/\D/g, "");
  if (format === "EAN13") {
    const body = (digits.length >= 12 ? digits : digits.padEnd(12, "0")).slice(0, 12);
    return body + checksum13(body);
  }
  if (format === "EAN8") {
    const body = (digits.length >= 7 ? digits : digits.padEnd(7, "0")).slice(0, 7);
    return body + checksum8(body);
  }
  if (format === "CODE39") {
    const clean = value.toUpperCase().replace(/[^0-9A-Z \-.$/+%]/g, "");
    return clean.slice(0, 24) || "CARD";
  }
  return value.trim() || "CARD";
}

function eanBits(format: "EAN13" | "EAN8", value: string) {
  const digits = displayCode(format, value);
  if (format === "EAN8") {
    let bits = "101";
    for (let i = 0; i < 4; i++) bits += L[Number(digits[i])]!;
    bits += "01010";
    for (let i = 4; i < 8; i++) bits += R[Number(digits[i])]!;
    return bits + "101";
  }
  const parity = PARITY[Number(digits[0])]!;
  let bits = "101";
  for (let i = 1; i <= 6; i++) {
    const digit = Number(digits[i]);
    bits += parity[i - 1] === "L" ? L[digit]! : G[digit]!;
  }
  bits += "01010";
  for (let i = 7; i <= 12; i++) bits += R[Number(digits[i])]!;
  return bits + "101";
}

function code128Bits(value: string) {
  const text = value.replace(/[^\x20-\x7e]/g, "").slice(0, 32) || "CARD";
  const codes = [104];
  for (const char of text) codes.push(char.charCodeAt(0) - 32);
  let sum = codes[0]!;
  for (let i = 1; i < codes.length; i++) sum += codes[i]! * i;
  codes.push(sum % 103);
  let bits = "";
  const paint = (pattern: string) => {
    let black = true;
    for (const width of pattern) {
      bits += (black ? "1" : "0").repeat(Number(width));
      black = !black;
    }
  };
  for (const code of codes) paint(CODE128[code]!);
  paint("2331112");
  return bits;
}

function code39Bits(value: string) {
  const text = `*${displayCode("CODE39", value)}*`;
  let bits = "";
  for (const char of text) {
    const pattern = CODE39[char] ?? CODE39["-"]!;
    let black = true;
    for (const width of pattern) {
      bits += (black ? "1" : "0").repeat(width === "w" ? 3 : 1);
      black = !black;
    }
    bits += "0";
  }
  return bits;
}

function linearBits(format: BarcodeFormat, value: string) {
  if (format === "EAN13") return eanBits("EAN13", value);
  if (format === "EAN8") return eanBits("EAN8", value);
  if (format === "CODE39") return code39Bits(value);
  return code128Bits(value);
}

export function BarcodeSvg({
  value,
  format,
  tall = false,
}: {
  value: string;
  format: BarcodeFormat;
  tall?: boolean;
}) {
  const t = useT();
  if (format === "QR" || format === "AZTEC" || format === "PDF417") {
    const qr = QRCode.create(displayCode("CODE128", value), { errorCorrectionLevel: "M" });
    const size = qr.modules.size;
    const cells: string[] = [];
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        if (qr.modules.get(row, col)) cells.push(`${col},${row}`);
      }
    }
    const quiet = 2;
    const dim = size + quiet * 2;
    return (
      <div className="grid justify-items-center gap-2">
        <svg viewBox={`0 0 ${dim} ${dim}`} className={tall ? "h-64 w-64" : "h-40 w-40"} role="img" aria-label={t("barcode.code", { format })}>
          <rect width={dim} height={dim} className="fill-scan" />
          {cells.map((cell) => {
            const [col, row] = cell.split(",").map(Number);
            return <rect key={cell} x={col! + quiet} y={row! + quiet} width="1" height="1" className="fill-ink" />;
          })}
        </svg>
        {format !== "QR" ? (
          <p className="text-center text-sm text-muted">{t("barcode.standin", { format })}</p>
        ) : null}
      </div>
    );
  }
  const bits = linearBits(format, value);
  const height = tall ? 168 : 96;
  let x = 0;
  const rects: { x: number; w: number }[] = [];
  for (const bit of bits) {
    if (bit === "1") {
      const last = rects[rects.length - 1];
      if (last && last.x + last.w === x) last.w += 1;
      else rects.push({ x, w: 1 });
    }
    x += 1;
  }
  return (
    <svg viewBox={`0 0 ${bits.length} ${height}`} className={tall ? "h-44 w-full" : "h-24 w-full"} role="img" aria-label={t("barcode.linear", { format })}>
      <rect width={bits.length} height={height} className="fill-scan" />
      {rects.map((rect) => (
        <rect key={`${rect.x}`} x={rect.x} y="0" width={rect.w} height={height} className="fill-ink" />
      ))}
    </svg>
  );
}
