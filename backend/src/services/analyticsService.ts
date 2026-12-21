export interface EngineeringMetricsInput {
  voltage: number | null;
  current: number | null;
  power: number | null;
  windSpeed: number | null;
  rpm: number | null;
  rotorDiameterM: number;
  airDensityKgM3: number;
  nominalCapacityW: number;
}

export interface ComputedInstantMetrics {
  electricalPowerW: number | null;
  sweptAreaM2: number;
  availableWindPowerW: number | null;
  powerCoefficientCp: number | null;
  turbineEfficiencyPct: number | null;
}

/**
 * Menghitung parameter teknik turbin angin secara fisika:
 * - P = V * I (bila power sensor tidak tersedia)
 * - A = pi * D^2 / 4
 * - Pwind = 0.5 * rho * A * v^3
 * - Cp = Pelectrical / Pwind (dibatasi validasi agar tidak memaksakan nilai saat data tidak tersedia)
 */
export function computeInstantEngineering(input: EngineeringMetricsInput): ComputedInstantMetrics {
  const sweptAreaM2 = (Math.PI * Math.pow(input.rotorDiameterM, 2)) / 4;

  let electricalPowerW: number | null = input.power;
  if (electricalPowerW === null && input.voltage !== null && input.current !== null) {
    electricalPowerW = Number((input.voltage * input.current).toFixed(2));
  }

  let availableWindPowerW: number | null = null;
  if (input.windSpeed !== null && input.windSpeed >= 0) {
    availableWindPowerW = Number(
      (0.5 * input.airDensityKgM3 * sweptAreaM2 * Math.pow(input.windSpeed, 3)).toFixed(2)
    );
  }

  let powerCoefficientCp: number | null = null;
  let turbineEfficiencyPct: number | null = null;
  if (electricalPowerW !== null && availableWindPowerW !== null && availableWindPowerW >= 1.0) {
    const rawCp = electricalPowerW / availableWindPowerW;
    powerCoefficientCp = Number(rawCp.toFixed(4));
    // Efisiensi relatif terhadap batas teoritis Betz (0.593) atau rasio konversi langsung (%)
    turbineEfficiencyPct = Number(Math.min(rawCp * 100, 100).toFixed(2));
  }

  return {
    electricalPowerW,
    sweptAreaM2: Number(sweptAreaM2.toFixed(4)),
    availableWindPowerW,
    powerCoefficientCp,
    turbineEfficiencyPct,
  };
}
