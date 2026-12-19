
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, ConfigDict
from typing import Literal

import pandas as pd
import joblib
from pathlib import Path
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
BASE_DIR = Path(__file__).resolve().parent

# from fastapi.middleware.cors import CORSMiddleware


# -------------------------------
# 1. Load trained artifacts
# -------------------------------

artifacts = joblib.load("final_model_artifacts.pkl")

model = artifacts["model"]
encoder = artifacts["encoder"]
features = artifacts["features"]
artifacts["threshold"]=0.2
threshold=0.2

app = FastAPI(
    title="Predictive Maintenance API",
    description="XGBoost based machine failure prediction",
    version="1.0.0"
)
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Development only
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# -------------------------------
# 2. Pydantic input validation
# -------------------------------

class MachineInput(BaseModel):

    air_temperature: float = Field(
        gt=200,
        description="Air temperature in Kelvin"
    )

    process_temperature: float = Field(
        gt=200,
        description="Process temperature in Kelvin"
    )

    rotational_speed: float = Field(
        gt=700,
        description="Rotational speed in RPM"
    )

    torque: float = Field(
        gt=0,
        description="Torque in Nm"
    )

    tool_wear: float = Field(
        ge=0,
        description="Tool wear in minutes"
    )

    machine_type: Literal["L", "M", "H"] = Field(
        alias="Type",
        description="Machine quality type"
    )

    model_config = ConfigDict(populate_by_name=True)


# -------------------------------
# 3. Home endpoint
# -------------------------------

@app.get("/")
def home():
    return FileResponse(BASE_DIR / "index.html")


# -------------------------------
# 4. Prediction endpoint
# -------------------------------

@app.post("/predict")
def predict_failure(machine: MachineInput):

    try:

        # Convert validated input into DataFrame
        df = pd.DataFrame([{
            "Air temperature _K_": machine.air_temperature,
            "Process temperature _K_": machine.process_temperature,
            "Rotational speed _rpm_": machine.rotational_speed,
            "Torque _Nm_": machine.torque,
            "Tool wear _min_": machine.tool_wear,
            "Type": machine.machine_type
        }])

        # One-hot encoding using fitted encoder
        encoded = encoder.transform(df[["Type"]])

        encoded_df = pd.DataFrame(
            encoded,
            columns=encoder.get_feature_names_out(),
            index=df.index
        )

        # Remove original Type column
        df = df.drop(columns=["Type"])

        # Join encoded columns
        df = pd.concat([df, encoded_df], axis=1)

        # Feature engineering
        df["power"] = (
            df["Torque _Nm_"] *
            df["Rotational speed _rpm_"]
        )

        df["temp_diff"] = (
           -1* df["Process temperature _K_"] +
            df["Air temperature _K_"]
        )

        # Verify expected model features
        missing_features = [
            col for col in features if col not in df.columns
        ]

        if missing_features:
            raise ValueError(
                f"Missing model features: {missing_features}"
            )

        # Maintain exact training feature order
        df = df[model.get_booster().feature_names]

        # Get failure probability
        probability = model.predict_proba(df)[0][1]

        # Apply tuned threshold
        prediction = int(probability >= threshold)
        if probability < 0.20:
          risk_level = "low"
        elif probability < 0.50:
          risk_level = "medium"
        else:
           risk_level = "high"

        return {
            "prediction": prediction,
            "verdict": (
                "Machine Failure"
                if prediction == 1
                else "No Machine Failure"
            ),
            "failure_probability": round(float(probability), 4),
            "risk_level": risk_level,
            "threshold_used": threshold
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

print(features)
print(encoder.get_feature_names_out())
print(model)
app.mount(
    "/static",
    StaticFiles(directory=BASE_DIR),
    name="static"
)