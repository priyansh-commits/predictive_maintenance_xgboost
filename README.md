# Predictive Maintenance: Machine Failure Prediction

An end-to-end machine learning project that predicts machine failures from sensor readings using **XGBoost** and the **AI4I 2020 Predictive Maintenance Dataset**.

The model is optimized for **Recall and F2-score** rather than accuracy, because missing an actual machine failure is more costly than raising a false alarm.

**Status:** Model training, evaluation, explainability, FastAPI integration, and backend deployment completed.

**Live Demo:** [Predictive Maintenance API](https://predictive-maintenance-xgboost-vepp.onrender.com/)
[Predictive Maintenance API Screenshot]<p>&nbsp;</p>

<img src="images/Capture.JPG" width="600" alt="Predictive Maintenance API Screenshot">

<p>&nbsp;</p>    


**API Documentation:** [Interactive Swagger UI](https://predictive-maintenance-xgboost-vepp.onrender.com/docs)
## Live Deployment

The FastAPI backend is deployed on Render.


## Results (Held-out Test Set)

2,000 samples | 68 actual failures

| Metric | Score |
|---|---:|
| Recall | 0.85 |
| Precision | 0.74 |
| F2 Score | 0.829 |
| PR-AUC | 0.884 |

**Decision Threshold: 0.20**

Selected using out-of-fold predictions on the training set, without using the test set for threshold selection.

## Dataset

- 10,000 observations with approximately 3.4% machine failures.
- Five numerical sensor features and one categorical machine-type feature.
- Machine types: L, M, H.
- Source: AI4I 2020 Predictive Maintenance Dataset.

![Class imbalance](images/class_imbalance.png)

**Note:** AI4I 2020 is a synthetic dataset. Results demonstrate the modelling approach, not guaranteed performance on real industrial machinery.

## Approach

1. **Data Cleaning:** Removed duplicates, `UDI`, `Product ID`, and failure-mode columns (`TWF`, `HDF`, `PWF`, `OSF`, `RNF`) to prevent target leakage.
2. **Encoding:** One-hot encoded machine type.
3. **Feature Engineering:** Created `power` (torque × rotational speed) and `temp_diff` (air temperature − process temperature).

![Correlation heatmap](images/correlation_heatmap.png)

4. **Model Comparison:** Compared six models using stratified 5-fold cross-validation: Logistic Regression, Decision Tree, Random Forest, Extra Trees, SVM, and XGBoost.
5. **Imbalance Handling:** Compared class weighting, SMOTE, and no balancing, with separate RandomizedSearchCV optimization.
6. **Threshold Tuning:** Evaluated thresholds from 0.05 to 0.95 using out-of-fold predictions.
7. **Final Evaluation:** Evaluated the selected model on the untouched test set, followed by SHAP explainability and error analysis.

### Imbalance Strategy Comparison

| Strategy | F2 | Recall | Precision | PR-AUC |
|---|---:|---:|---:|---:|
| Class Weight | 0.811 | 0.827 | 0.754 | 0.860 |
| SMOTE | 0.782 | 0.793 | 0.744 | 0.848 |
| No Balancing | 0.770 | 0.745 | 0.890 | 0.850 |

### Threshold Tuning

![Threshold tuning](images/threshold_tuning.png)

Threshold tuning brought the three strategies closer, with best F2 scores ranging approximately from 0.78 to 0.82.

## Model Explainability and Error Analysis

SHAP analysis highlights the influence of sensor readings on failure predictions.

![SHAP summary plot](images/shap_summary.png)

Important features include:
- Tool wear
- Rotational speed
- Power
- Torque
- Temperature difference

### Confusion Matrix

![Confusion matrix](images/confusion_matrix.png)

## Deployment and API

The trained XGBoost model is exported using `joblib` and served through a **FastAPI backend**, deployed on Render.

### Live Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/` | GET | API welcome/status |
| `/health` | GET | Health check |
| `/predict` | POST | Predict machine failure |

### Example Prediction Request

`POST /predict`

```json
{
  "air_temperature": 255,
  "process_temperature": 201,
  "rotational_speed": 701,
  "torque": 1,
  "tool_wear": 0,
  "Type": "L"
}
```

### Try the API

- [Live API](https://predictive-maintenance-xgboost-vepp.onrender.com/)
- [Swagger Documentation](https://predictive-maintenance-xgboost-vepp.onrender.com/docs)

Use Swagger UI to submit sensor readings and test predictions interactively.

**Note:** Render's free-tier services may take some time to wake up after inactivity.

## Key Findings

- Feature engineering improved XGBoost F2 from 0.674 to 0.750 over raw features during model comparison.
- Class weighting performed better than SMOTE in cross-validation.
- Reducing the classification threshold from 0.5 to 0.2 improved failure detection at the expense of precision.
- SHAP provided insight into the sensor features driving model predictions.

## Limitations

- Synthetic dataset with relatively few failure observations.
- Only 68 failures in the held-out test set.
- Threshold and hyperparameters were tuned using the same CV folds, making CV estimates somewhat optimistic.
- Real-world industrial validation is still required.

## Tech Stack

**Machine Learning:** Python, Pandas, NumPy, Scikit-learn, XGBoost, Imbalanced-learn

**Explainability & Visualization:** SHAP, Matplotlib, Seaborn

**Backend & Deployment:** FastAPI, Pydantic, Joblib, Render

**Development:** Jupyter Notebook, Git, GitHub

## Run Locally

```bash
git clone https://github.com/priyansh-commits/predictive_maintenance_xgboost.git

cd predictive_maintenance_xgboost

pip install -r requirements.txt

uvicorn main:app --reload
```

Open:

`http://127.0.0.1:8000/docs`

The original modelling notebook can be run separately:

```bash
jupyter notebook predictive_maintenance.ipynb
```

The dataset loads through `kagglehub` from `stephanmatzka/predictive-maintenance-dataset-ai4i-2020`. A Kaggle account may be required for the initial download.

## Roadmap

- [x] Exploratory Data Analysis and feature engineering
- [x] Model comparison and hyperparameter tuning
- [x] Imbalance handling and threshold optimization
- [x] SHAP explainability and error analysis
- [x] Export trained model using Joblib
- [x] FastAPI backend integration
- [x] Deploy backend on Render
- [x] Frontend integration and live prediction interface
- [x] Add frontend demo link

## Author

**Priyansh Khetarpal**  
B.Tech Electronics and Communication Engineering  
Delhi Technological University

GitHub: [priyansh-commits](https://github.com/priyansh-commits)

Project Repository: [Predictive Maintenance XGBoost](https://github.com/priyansh-commits/predictive_maintenance_xgboost)
