const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TABLE = process.env.SUPABASE_TABLE || "lotto_draws";

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
    body: JSON.stringify(body),
  };
}

function getBaseUrl() {
  return `${SUPABASE_URL}/rest/v1/${TABLE}`;
}

function normalizeNumbers(numbers) {
  if (!Array.isArray(numbers)) {
    return null;
  }

  const cleaned = numbers
    .map((value) => Number.parseInt(value, 10))
    .filter((value) => Number.isInteger(value) && value >= 1 && value <= 45);

  if (cleaned.length !== 6) {
    return null;
  }

  return Array.from(new Set(cleaned)).sort((a, b) => a - b);
}

async function listDraws(limit) {
  const url = new URL(getBaseUrl());
  url.searchParams.set("select", "id,round_number,round_label,numbers,created_at");
  url.searchParams.set("order", "round_number.desc");
  url.searchParams.set("limit", String(limit));

  const response = await fetch(url, {
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Supabase list failed: ${response.status} ${text}`);
  }

  return response.json();
}

async function insertDraw(payload) {
  const response = await fetch(getBaseUrl(), {
    method: "POST",
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Supabase insert failed: ${response.status} ${text}`);
  }

  return response.json();
}

module.exports = async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(500).json({
      error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.",
    });
  }

  try {
    if (req.method === "GET") {
      const limit = Math.min(Number.parseInt(req.query.limit || "5", 10) || 5, 50);
      const items = await listDraws(limit);
      return res.status(200).json({ items });
    }

    if (req.method === "POST") {
      const payload =
        typeof req.body === "string" && req.body.length > 0 ? JSON.parse(req.body) : req.body || {};
      const numbers = normalizeNumbers(payload.numbers);
      const roundNumber = Number.parseInt(payload.round_number, 10);
      const roundLabel = String(payload.round_label || "").trim();

      if (!numbers || !Number.isInteger(roundNumber) || roundNumber < 1 || !roundLabel) {
        return res.status(400).json({
          error: "Invalid payload. Expected round_number, round_label, and six lottery numbers.",
        });
      }

      const inserted = await insertDraw({
        round_number: roundNumber,
        round_label: roundLabel,
        numbers,
      });

      return res.status(200).json({ item: inserted?.[0] || null });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};
