"""
KIANSANTANG ML Inference Service — CITA ITB
FastAPI microservice untuk klasifikasi performa turbin angin berbasis Support Vector Machine (SVM).
Mendukung model .joblib kustom hasil pelatihan peneliti CITA ITB, dengan fallback analitik berbasis fisika
apabila model terlatih belum dipasang.
"""

import math
import os
from typing import Optional
import joblib
import numpy as np
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(
    title="KIANSANTANG SVM Inference Service",
    description="Layanan inferensi klasifikasi performa turbin angin CITA ITB",
    version="1.0.0",
)

MODEL_PATH = os.getenv("MODEL_PATH", "/app/models/svm_turbine_model.joblib")
LOADED_MODEL = None


def try_load_model():
    global LOADED_MODEL
    if os.path.exists(MODEL_PATH):
        try:
            LOADED_MODEL = joblib.load(MODEL_PATH)
        except Exception as exc:
            print(f"[ML-Service] Gagal memuat model SVM dari {MODEL_PATH}: {exc}")
            LOADED_MODEL = None


try_load_model()


class TelemetryFeatures(BaseModel):
    turbine_code: str
    voltage: Optional[float] = None
    current: Optional[float] = None
    power: Optional[float] = None
    wind_speed: Optional[float] = None
    rpm: Optional[float] = None
    rotor_diameter_m: float = Field(default=2.4, gt=0)
    air_density_kg_m3: float = Field(default=1.225, gt=0)
    nominal_capacity_w: float = Field(default=1000.0, gt=0)
    cut_in_wind_speed: float = Field(default=2.5, ge=0)
    max_voltage_v: float = Field(default=240.0, gt=0)
    max_current_a: float = Field(default=15.0, gt=0)
    max_rpm: float = Field(default=350.0, gt=0)


class ClassificationResult(BaseModel):
    classification: str  # Optimal | Inefficient | Anomaly | Insufficient Data
    confidence: float
    power_coefficient: Optional[float]
    engine: str  # svm_model | physics_heuristic_fallback
    note_id: str


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_loaded": LOADED_MODEL is not None,
        "model_path": MODEL_PATH,
    }


@app.post("/predict", response_model=ClassificationResult)
def predict(features: TelemetryFeatures):
    if (
        features.wind_speed is None
        or features.power is None
        or features.voltage is None
        or features.current is None
    ):
        return ClassificationResult(
            classification="Insufficient Data",
            confidence=1.0,
            power_coefficient=None,
            engine="physics_heuristic_fallback",
            note_id="Parameter pengukuran belum lengkap untuk klasifikasi performa.",
        )

    area = math.pi * (features.rotor_diameter_m ** 2) / 4.0
    p_wind = 0.5 * features.air_density_kg_m3 * area * (max(features.wind_speed, 0.0) ** 3)
    cp = (features.power / p_wind) if p_wind > 1.0 else None

    if LOADED_MODEL is not None:
        vec = np.array([[
            features.voltage,
            features.current,
            features.power,
            features.wind_speed,
            features.rpm or 0.0,
            cp or 0.0,
        ]])
        pred = str(LOADED_MODEL.predict(vec)[0])
        conf = 0.85
        if hasattr(LOADED_MODEL, "predict_proba"):
            proba = LOADED_MODEL.predict_proba(vec)[0]
            conf = float(np.max(proba))
        return ClassificationResult(
            classification=pred,
            confidence=round(conf, 3),
            power_coefficient=round(cp, 4) if cp is not None else None,
            engine="svm_model",
            note_id=f"Klasifikasi dihasilkan oleh model SVM CITA ITB (keyakinan {round(conf*100,1)}%).",
        )

    # Fallback heuristik fisika yang konservatif (tidak menyimpulkan kerusakan pasti)
    if (
        features.voltage > features.max_voltage_v
        or features.current > features.max_current_a
        or (features.rpm is not None and features.rpm > features.max_rpm)
        or (cp is not None and cp > 0.593)  # Melampaui Betz limit -> indikasi anomali sensor/kalibrasi
    ):
        return ClassificationResult(
            classification="Anomaly",
            confidence=0.88,
            power_coefficient=round(cp, 4) if cp is not None else None,
            engine="physics_heuristic_fallback",
            note_id="Terdeteksi penyimpangan batas operasi atau rasio daya melampaui batas fisika teoritis; disarankan verifikasi sensor.",
        )

    if features.wind_speed >= features.cut_in_wind_speed:
        if features.power < 5.0 or (cp is not None and cp < 0.12):
            return ClassificationResult(
                classification="Inefficient",
                confidence=0.82,
                power_coefficient=round(cp, 4) if cp is not None else None,
                engine="physics_heuristic_fallback",
                note_id="Kecepatan angin mencukupi namun konversi daya listrik relatif rendah terhadap energi angin tersedia.",
            )
        return ClassificationResult(
            classification="Optimal",
            confidence=0.90,
            power_coefficient=round(cp, 4) if cp is not None else None,
            engine="physics_heuristic_fallback",
            note_id="Operasi berada pada rentang konversi energi yang wajar terhadap kecepatan angin terukur.",
        )

    return ClassificationResult(
        classification="Optimal",
        confidence=0.78,
        power_coefficient=round(cp, 4) if cp is not None else None,
        engine="physics_heuristic_fallback",
        note_id="Kecepatan angin di bawah ambang cut-in; turbin berada pada kondisi standby normal.",
    )
