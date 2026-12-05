/* ==========================================================================
   Hardware / telemetry boundary.

   Every reading the dashboards show passes through this adapter, so a future
   ESP32 (or any meter gateway) can be plugged in without touching the
   dashboards. Readings always carry `source`:
     - 'measured'   : came from real hardware (only the ESP32 adapter can say this)
     - 'simulated'  : generated in the browser for the demo
     - 'unavailable': no reading; the UI must say so, never invent a value

   Nothing in this build is connected to hardware. The ESP32 adapter below is a
   documented placeholder that reports "disconnected".
   ========================================================================== */

const round1 = (v) => Math.round(v * 10) / 10;

/** Simulated building (non-EV) load for a small residential block, in kW. */
export function simulatedBuildingLoadKw(ms = Date.now()) {
  const d = new Date(ms);
  const hours = d.getHours() + d.getMinutes() / 60;
  // Evening peak around 20:00, slow drift every few minutes.
  const daily = 1.1 * Math.sin(((hours - 14) / 24) * 2 * Math.PI);
  const drift = 0.35 * Math.sin(ms / 420000);
  return round1(Math.max(1.5, 5 + daily + drift));
}

const simulatedAdapter = {
  id: 'simulated',
  label: 'Simulated (browser demo)',
  connected: false,
  readBuildingLoad(now = Date.now()) {
    return { kw: simulatedBuildingLoadKw(now), source: 'simulated', at: new Date(now).toISOString() };
  },
  /** Real-time per-session telemetry is never simulated: returns null. */
  readSessionTelemetry() {
    return null;
  },
};

/**
 * ESP32 adapter placeholder. To integrate hardware, implement these two
 * methods against the gateway (MQTT/WebSocket/REST) and set
 * VITE_TELEMETRY_ADAPTER=esp32. Until then it reports no data.
 */
const esp32Adapter = {
  id: 'esp32',
  label: 'ESP32 gateway (not connected)',
  connected: false,
  readBuildingLoad(now = Date.now()) {
    return { kw: null, source: 'unavailable', at: new Date(now).toISOString() };
  },
  readSessionTelemetry() {
    return null;
  },
};

const chosen = (import.meta.env?.VITE_TELEMETRY_ADAPTER || 'simulated') === 'esp32' ? esp32Adapter : simulatedAdapter;

export function getTelemetryAdapter() {
  return chosen;
}

export default chosen;
