# Predictive Maintenance: Machine Failure Prediction

Predicts whether a machine will fail from sensor readings, using XGBoost on the **AI4I 2020 Predictive Maintenance** dataset. The model is tuned for **recall and F2** rather than accuracy, because a missed failure costs far more than a false alarm.

> **Status:** Modelling and evaluation complete. Deployment (Streamlit app / API) in progress.

## Results (held-out test set, 2,000 samples, 68 failures)

| Metric | Score |
|---|---|
| Recall (failures caught) | 0.85 |
| Precision | 0.74 |
| F2 score | 0.829 |
| PR-AUC | 0.884 |

Chosen decision threshold: **0.20** (selected via out-of-fold predictions on the training set, not on the test set).

## Dataset

- 10,000 rows, 3.4% failures (about 28 healthy machines per failing one)

![Class imbalance](images/class_imbalance.png)

- Features: air temperature, process temperature, rotational speed, torque, tool wear, machine type (L/M/H)
- Note: AI4I 2020 is a **synthetic** dataset, so results show the method works, not how it would do on real factory data

## Approach

1. **Cleaning:** removed duplicates and dropped `UDI` and `Product ID`. Also dropped the failure-mode columns (`TWF`, `HDF`, `PWF`, `OSF`, `RNF`) because they leak the target.
2. **Encoding:** one-hot encoded machine type.
3. **Feature engineering:** `power` (torque x speed) and `temp_diff` (air minus process temperature).

![Correlation heatmap](images/correlation_heatmap.png)

4. **Feature set comparison:** tested Original, +temp_diff, +power, +both across 6 models (Logistic Regression, Decision Tree, Random Forest, Extra Trees, SVM, XGBoost) with stratified 5-fold CV. XGBoost with both engineered features scored best on F2.
5. **Imbalance handling:** compared no balancing, SMOTE, and class weighting (`scale_pos_weight`), each with its own `RandomizedSearchCV` (25 iterations, 5-fold, scored on F2).
6. **Threshold tuning:** swept thresholds from 0.05 to 0.95 on out-of-fold predictions.
7. **Final evaluation:** single pass on the untouched test set, plus SHAP and error analysis of missed failures by machine type.

### Imbalance strategy comparison (CV, after tuning)

| Strategy | F2 | Recall | Precision | PR-AUC |
|---|---|---|---|---|
| Class weight | 0.811 | 0.827 | 0.754 | 0.860 |
| SMOTE | 0.782 | 0.793 | 0.744 | 0.848 |
| No balancing | 0.770 | 0.745 | 0.890 | 0.850 |

### Threshold tuning

![F2 vs threshold for each imbalance strategy](images/threshold_tuning.png)

With threshold tuning, the three strategies end up close (best F2 0.78 to 0.82), so the gap between them is within fold-to-fold noise (F2 std is about 0.04).

## Model explainability and errors

SHAP summary (higher tool wear, higher temperature difference and lower rotational speed push predictions towards failure):

![SHAP summary plot](images/shap_summary.png)

Confusion matrix on the test set at threshold 0.20:

![Confusion matrix](images/confusion_matrix.png)

## Key findings

- Engineering `power` and `temp_diff` lifted XGBoost F2 from 0.674 to 0.750 over the raw features.
- SMOTE did not clearly beat plain class weighting or threshold tuning.
- Lowering the threshold from 0.5 to 0.2 trades precision for recall, which is the right trade for maintenance use.
- SHAP shows tool wear, rotational speed, power, torque and temperature difference as the main drivers of failure predictions.

## Limitations

- Synthetic data with a small number of failures (68 in the test set), so metrics have wide uncertainty.
- Threshold and hyperparameters were tuned on the same CV folds, so CV scores are slightly optimistic. The test set was used only for the final report.

## Tech stack

Python, pandas, NumPy, scikit-learn, XGBoost, imbalanced-learn, SHAP, Matplotlib, Seaborn

## Run it

```bash
git clone https://github.com/priyansh-commits/predictive_maintenance_xgboost.git
cd predictive_maintenance_xgboost
pip install -r requirements.txt
jupyter notebook predictive_maintenance.ipynb
```

The dataset loads via `kagglehub` (`stephanmatzka/predictive-maintenance-dataset-ai4i-2020`), so a Kaggle account may be needed on first run.

## Roadmap

- [x] EDA, feature engineering, model comparison
- [x] Imbalance handling and threshold tuning
- [x] SHAP and error analysis
- [ ] Save final model with `joblib`
- [ ] Streamlit app for live failure-probability prediction
- [ ] Deploy (Streamlit Community Cloud / Hugging Face Spaces)
- [ ] Add live demo link here

## Author

**Priyansh**, B.Tech ECE, Delhi Technological University
GitHub: [priyansh-commits](https://github.com/priyansh-commits)
