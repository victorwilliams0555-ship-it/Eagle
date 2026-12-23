import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const COINS: Record<string, string> = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  BNB: "binancecoin",
  XRP: "ripple",
  ADA: "cardano",
  DOGE: "dogecoin",
  LTC: "litecoin",
};

const COIN_PRICE_URL = `https://api.coingecko.com/api/v3/simple/price?${new URLSearchParams({
  ids: Object.values(COINS).join(","),
  vs_currencies: "usd",
  include_24hr_change: "true",
})}`;
const FX_URL = "https://open.er-api.com/v6/latest/USD";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const [coinResponse, fxResponse] = await Promise.all([fetch(COIN_PRICE_URL), fetch(FX_URL)]);
    if (!coinResponse.ok || !fxResponse.ok) {
      return json({ error: "Live market data is temporarily unavailable." }, 502);
    }
    const coinBody: unknown = await coinResponse.json();
    const fxBody: unknown = await fxResponse.json();
    if (!isRecord(coinBody) || !isRecord(fxBody) || !isRecord(fxBody.rates)) {
      return json({ error: "Live market data was not in the expected format." }, 502);
    }

    const now = new Date().toISOString();
    const priceRows = Object.entries(COINS).flatMap(([symbol, id]) => {
      const entry = coinBody[id];
      if (!isRecord(entry) || typeof entry.usd !== "number" || entry.usd <= 0) return [];
      return [{
        symbol,
        usd_price: entry.usd,
        change_24h: typeof entry.usd_24h_change === "number" ? entry.usd_24h_change : 0,
        updated_at: now,
      }];
    });
    const fxRows = Object.entries(fxBody.rates).flatMap(([currency, rate]) =>
      /^[A-Z]{3}$/.test(currency) && typeof rate === "number" && rate > 0
        ? [{ currency, usd_rate: rate, updated_at: now }]
        : []
    );
    if (priceRows.length === 0 || fxRows.length === 0) {
      return json({ error: "Live market data was empty." }, 502);
    }

    const { error: priceError } = await supabase.from("market_prices").upsert(priceRows);
    if (priceError) throw priceError;
    const { error: fxError } = await supabase.from("fx_rates").upsert(fxRows);
    if (fxError) throw fxError;

    return json({ prices: priceRows.length, currencies: fxRows.length, updatedAt: now });
  } catch (error) {
    console.error("market-rates refresh failed", error);
    return json({ error: "Could not refresh live market rates. Please try again." }, 500);
  }
});
