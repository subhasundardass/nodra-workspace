export function formatDate(
  date: Date | string | number | null | undefined,
  opts: Intl.DateTimeFormatOptions = {},
) {
  if (date == null || date === "") return "";

  try {
    const parsed =
      typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? new Date(`${date}T00:00:00`)
        : new Date(date);

    if (Number.isNaN(parsed.getTime())) return "";

    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      ...opts,
    }).format(parsed);
  } catch {
    return "";
  }
}

//--Timestamp

export function formatTimestamp(
  date: Date | string | number | null | undefined,
  opts: Intl.DateTimeFormatOptions = {},
) {
  if (date == null || date === "") return "";

  try {
    const parsed = date instanceof Date ? date : new Date(date);

    if (Number.isNaN(parsed.getTime())) return "";

    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      ...opts,
    }).format(parsed);
  } catch {
    return "";
  }
}

// --- Money Format
//formatMoney(1250, { style: "currency", currency: "INR" });
export function formatMoney(
  value: number | string | null | undefined,
  opts: Intl.NumberFormatOptions = {},
) {
  if (value == null || value === "") return "";

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) return "";

  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    ...opts,
  }).format(parsed);
}

// Format Number
export function formatNumber(value: unknown, decimals = 0): string {
  const number = Number(value ?? 0);

  return number.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

// amount in Worrd
export function amountInWords(amount: number): string {
  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];

  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];

  function convertBelowThousand(num: number): string {
    let words = "";

    if (num >= 100) {
      words += `${ones[Math.floor(num / 100)]} Hundred `;
      num %= 100;
    }

    if (num >= 20) {
      words += `${tens[Math.floor(num / 10)]} `;
      num %= 10;
    }

    if (num > 0) {
      words += `${ones[num]} `;
    }

    return words.trim();
  }

  function convertIndian(num: number): string {
    if (num === 0) return "Zero";

    const parts: string[] = [];

    const crore = Math.floor(num / 10000000);
    num %= 10000000;

    const lakh = Math.floor(num / 100000);
    num %= 100000;

    const thousand = Math.floor(num / 1000);
    num %= 1000;

    const remainder = num;

    if (crore) parts.push(`${convertBelowThousand(crore)} Crore`);
    if (lakh) parts.push(`${convertBelowThousand(lakh)} Lakh`);
    if (thousand) parts.push(`${convertBelowThousand(thousand)} Thousand`);
    if (remainder) parts.push(convertBelowThousand(remainder));

    return parts.join(" ");
  }

  if (!Number.isFinite(amount) || amount < 0) {
    return "Invalid Amount";
  }

  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  const rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);

  let result = `Rupees ${convertIndian(rupees)}`;

  if (paise > 0) {
    result += ` and ${convertIndian(paise)} Paise`;
  }

  return `${result} Only`;
}
