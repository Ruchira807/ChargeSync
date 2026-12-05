/**
 * MOCK FORECAST API. Forecasts, metrics and model comparison come from the (future) backend.
 * All numbers here are DEMO values, not output of a trained model. Confidence bands are supplied
 * for the 1-hour horizon only, to demonstrate the "only if supplied" behaviour.
 */
const LATENCY_MS = 450;
const delay = (ms = LATENCY_MS) => new Promise((resolve) => setTimeout(resolve, ms));
const STEP_MS = 5 * 60000;
const HISTORY_POINTS = 37; // 3 hours of 5-minute history
const round1 = (v) => Math.round(v * 10) / 10;

function loadAt(ms) {
  const d = new Date(ms);
  const hours = d.getHours() + d.getMinutes() / 60;
  return 127 + 7 * Math.sin(((hours - 14) / 24) * 2 * Math.PI) + 2.2 * Math.sin(ms / 900000);
}

const MODELS = {
  '15m': {
    selected: 'lightgbm',
    models: [
      { id: 'random_forest', name: 'Random Forest', mae: 3.1, rmse: 4.2, r2: 0.94, trainSeconds: 41, inferenceMs: 38 },
      { id: 'xgboost', name: 'XGBoost', mae: 2.7, rmse: 3.8, r2: 0.95, trainSeconds: 26, inferenceMs: 9 },
      { id: 'lightgbm', name: 'LightGBM', mae: 2.6, rmse: 3.6, r2: null, trainSeconds: 14, inferenceMs: 6 },
    ],
  },
  '1h': {
    selected: 'xgboost',
    models: [
      { id: 'random_forest', name: 'Random Forest', mae: 6.2, rmse: 8.1, r2: 0.86, trainSeconds: 44, inferenceMs: 41 },
      { id: 'xgboost', name: 'XGBoost', mae: 5.4, rmse: 7.3, r2: 0.89, trainSeconds: 28, inferenceMs: 10 },
      { id: 'lightgbm', name: 'LightGBM', mae: 5.5, rmse: 7.1, r2: 0.89, trainSeconds: 15, inferenceMs: 6 },
    ],
  },
};

export const forecastService = {
  /** horizon: '15m' | '1h' */
  async getForecast(horizon) {
    await delay();
    if (!MODELS[horizon]) throw new Error('Unsupported forecast horizon.');
    const nowMs = Math.floor(Date.now() / STEP_MS) * STEP_MS;
    const futureSteps = horizon === '15m' ? 3 : 12;
    const comparison = MODELS[horizon];
    const hasBand = horizon === '1h';

    const history = [];
    for (let i = HISTORY_POINTS - 1; i >= 0; i -= 1) {
      const t = nowMs - i * STEP_MS;
      history.push({
        t,
        actualKw: round1(loadAt(t) + 0.8 * Math.sin(t / 240000)),
        // Backtest: what the model predicted for these past intervals, supplied by the backend.
        predictedKw: i <= 12 ? round1(loadAt(t) + 1.6 * Math.sin(t / 310000)) : null,
      });
    }
    const future = [];
    for (let i = 1; i <= futureSteps; i += 1) {
      const t = nowMs + i * STEP_MS;
      const value = loadAt(t) + 1.1;
      const spread = hasBand ? 1.5 + i * 0.5 : null;
      future.push({ t, predictedKw: round1(value), confidenceKw: hasBand ? [round1(value - spread), round1(value + spread)] : null });
    }

    return {
      horizon,
      generatedAt: new Date().toISOString(),
      forecastSource: 'forecast',
      historySource: 'simulated',
      dataLabel: 'synthetic', // synthetic | public | backend (PRD 10.6)
      modelVersion: `${comparison.selected}-demo-0.1`,
      selectedModelId: comparison.selected,
      stepMinutes: 5,
      nowMs,
      history,
      future,
      hasConfidence: hasBand,
      confidenceLevelPct: hasBand ? 80 : null,
      evaluation: { split: 'Chronological train / validation / test', metrics: ['MAE (kW)', 'RMSE (kW)', 'R² (optional)'] },
      models: comparison.models,
    };
  },
};

export default forecastService;