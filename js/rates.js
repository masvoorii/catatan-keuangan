// Pengambilan & cache kurs pasar live (Valas & Emas) + override kurs custom / bluValas
import {
  RATES_CACHE_KEY,
  RATES_TTL_MS,
  SUPPORTED_ASSETS,
  TROY_OZ_TO_GRAM,
  getAssetSpec,
} from './config.js';

export function getDefaultRatesState() {
  const ratesIdr = {};
  SUPPORTED_ASSETS.forEach((a) => {
    ratesIdr[a.code] = a.defaultRateIdr;
  });
  return {
    ratesIdr,
    fetchedAt: 0,
    goldLive: false,
    fxLive: false,
    source: 'Estimasi default',
    loading: false,
  };
}

export function loadCachedRates() {
  try {
    const raw = localStorage.getItem(RATES_CACHE_KEY);
    if (!raw) return getDefaultRatesState();
    const parsed = JSON.parse(raw);
    const base = getDefaultRatesState();
    if (parsed && parsed.ratesIdr && typeof parsed.ratesIdr === 'object') {
      return {
        ...base,
        ...parsed,
        ratesIdr: { ...base.ratesIdr, ...parsed.ratesIdr },
        loading: false,
      };
    }
  } catch {}
  return getDefaultRatesState();
}

function saveCachedRates(state) {
  try {
    localStorage.setItem(RATES_CACHE_KEY, JSON.stringify({
      ratesIdr: state.ratesIdr,
      fetchedAt: state.fetchedAt,
      goldLive: state.goldLive,
      fxLive: state.fxLive,
      source: state.source,
    }));
  } catch {}
}

async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function refreshMarketRates(currentRates, { force = false } = {}) {
  const base = currentRates ? { ...currentRates, ratesIdr: { ...currentRates.ratesIdr } } : loadCachedRates();
  const isFresh = base.fetchedAt && (Date.now() - base.fetchedAt < RATES_TTL_MS);
  if (!force && isFresh && base.fxLive) {
    return base;
  }

  let fxOk = false;
  let goldOk = false;

  // 1. Kurs Valas gratis & CORS-friendly (open.er-api.com)
  try {
    const fxData = await fetchJsonWithTimeout('https://open.er-api.com/v6/latest/USD');
    const usdToIdr = Number(fxData?.rates?.IDR);
    if (usdToIdr > 0) {
      base.ratesIdr.USD = Math.round(usdToIdr);
      ['SGD', 'EUR', 'JPY', 'AUD', 'MYR'].forEach((code) => {
        const usdToCode = Number(fxData?.rates?.[code]);
        if (usdToCode > 0) {
          base.ratesIdr[code] = Number((usdToIdr / usdToCode).toFixed(code === 'JPY' ? 2 : 0));
        }
      });
      fxOk = true;
    }
  } catch {}

  // 2. Harga Emas per troy ounce -> gram (fawazahmed0/currency-api di jsDelivr)
  try {
    const goldData = await fetchJsonWithTimeout(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/xau.json'
    );
    const xauIdr = Number(goldData?.xau?.idr);
    if (xauIdr > 0) {
      base.ratesIdr.XAU = Math.round(xauIdr / TROY_OZ_TO_GRAM);
      goldOk = true;
    }
  } catch {
    // Fallback: hitung dari usd.json jika xau.json gagal
    try {
      const usdAlt = await fetchJsonWithTimeout(
        'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json'
      );
      const idrPerUsd = Number(usdAlt?.usd?.idr);
      const xauPerUsd = Number(usdAlt?.usd?.xau);
      if (idrPerUsd > 0 && xauPerUsd > 0) {
        base.ratesIdr.XAU = Math.round((idrPerUsd / xauPerUsd) / TROY_OZ_TO_GRAM);
        goldOk = true;
      }
      if (!fxOk && idrPerUsd > 0) {
        base.ratesIdr.USD = Math.round(idrPerUsd);
        fxOk = true;
      }
    } catch {}
  }

  if (fxOk || goldOk) {
    base.fetchedAt = Date.now();
    base.fxLive = fxOk || base.fxLive;
    base.goldLive = goldOk || base.goldLive;
    base.source = fxOk && goldOk
      ? 'Kurs pasar live (FX + Emas)'
      : fxOk
      ? 'Kurs pasar live (FX)'
      : 'Kurs pasar live (Emas)';
    saveCachedRates(base);
  } else if (!base.fetchedAt) {
    base.source = 'Offline • Estimasi default';
  }

  return base;
}

export function getEffectiveAssetRate(asset, ratesState) {
  const spec = getAssetSpec(asset?.code);
  const marketRate = Number(ratesState?.ratesIdr?.[asset?.code]) || spec.defaultRateIdr;
  const customRate = Number(asset?.customRateIdr) || 0;
  const spreadIdr = Number(asset?.spreadIdr) || 0;

  if (customRate > 0) {
    return {
      rate: customRate,
      marketRate,
      source: 'Custom (blu/Manual)',
      isCustom: true,
    };
  }
  if (spreadIdr !== 0) {
    return {
      rate: Math.max(0, marketRate + spreadIdr),
      marketRate,
      source: 'Pasar + Spread',
      isCustom: false,
    };
  }
  return {
    rate: marketRate,
    marketRate,
    source: ratesState?.fetchedAt ? 'Pasar' : 'Estimasi',
    isCustom: false,
  };
}

export function getAssetValuation(asset, ratesState) {
  const eff = getEffectiveAssetRate(asset, ratesState);
  const qty = Math.max(0, Number(asset?.quantity) || 0);
  const costBasisIdr = Math.max(0, Number(asset?.costBasisIdr) || 0);
  const marketValueIdr = qty * eff.rate;
  const avgBuyRate = qty > 0 ? costBasisIdr / qty : 0;
  const pnlIdr = marketValueIdr - costBasisIdr;
  const pnlPct = costBasisIdr > 0 ? (pnlIdr / costBasisIdr) * 100 : 0;
  return {
    ...eff,
    qty,
    costBasisIdr,
    marketValueIdr,
    avgBuyRate,
    pnlIdr,
    pnlPct,
  };
}
