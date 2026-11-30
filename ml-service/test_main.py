import datetime
import unittest
from fastapi.testclient import TestClient
from main import app


class TestQuickBiteMLService(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_health_reports_dependencies(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["status"], "healthy")
        self.assertIn("dependencies", data)
        self.assertTrue(data["dependencies"]["numpy"])
        self.assertIsInstance(data["dependencies"]["scikit_learn"], bool)

    def test_forecast_insufficient_data_honesty(self):
        res = self.client.post(
            "/forecast",
            json={
                "targetDate": "2026-12-01",
                "targetDayOfWeek": 1,
                "targetMealPeriod": "LUNCH",
                "items": [
                    {
                        "itemId": "item-1",
                        "name": "Paneer Wrap",
                        "price": 75,
                        "confirmedScheduledQty": 3,
                    }
                ],
                "history": [
                    {"date": "2026-11-28", "dayOfWeek": 5, "itemId": "item-1", "qtySold": 8},
                    {"date": "2026-11-29", "dayOfWeek": 6, "itemId": "item-1", "qtySold": 4},
                ],
            },
        )
        self.assertEqual(res.status_code, 200)
        f = res.json()["forecasts"][0]
        self.assertEqual(f["dataSufficiency"], "INSUFFICIENT_DATA")
        self.assertIsNone(f["validationMetrics"]["mae"])
        self.assertEqual(f["historicalDaysObserved"], 2)

    def test_forecast_baseline_and_trained_model(self):
        start = datetime.date(2026, 9, 1)
        history_15 = [
            {
                "date": (start + datetime.timedelta(days=i)).isoformat(),
                "dayOfWeek": (start + datetime.timedelta(days=i)).weekday(),
                "itemId": "item-base",
                "qtySold": 12 + (i % 5),
            }
            for i in range(15)
        ]
        history_60 = [
            {
                "date": (start + datetime.timedelta(days=i)).isoformat(),
                "dayOfWeek": (start + datetime.timedelta(days=i)).weekday(),
                "itemId": "item-ml",
                "qtySold": 20 + (3 if (start + datetime.timedelta(days=i)).weekday() < 5 else -6) + (i % 4),
            }
            for i in range(60)
        ]
        res = self.client.post(
            "/forecast",
            json={
                "targetDate": "2026-11-15",
                "targetDayOfWeek": 6,
                "targetMealPeriod": "LUNCH",
                "items": [
                    {"itemId": "item-base", "name": "Masala Chai", "price": 20, "confirmedScheduledQty": 0},
                    {"itemId": "item-ml", "name": "Veg Burger", "price": 60, "confirmedScheduledQty": 0},
                ],
                "history": history_15 + history_60,
            },
        )
        self.assertEqual(res.status_code, 200)
        by_id = {f["itemId"]: f for f in res.json()["forecasts"]}
        self.assertEqual(by_id["item-base"]["dataSufficiency"], "BASELINE_HEURISTIC")
        self.assertIsNotNone(by_id["item-base"]["validationMetrics"]["mae"])
        self.assertEqual(by_id["item-ml"]["dataSufficiency"], "TRAINED_MODEL")
        self.assertIsNotNone(by_id["item-ml"]["validationMetrics"]["rmse"])
        self.assertIsNotNone(by_id["item-ml"]["validationMetrics"]["mape"])

    def test_recommendations_cold_start_and_personalized(self):
        items = [
            {
                "itemId": "m1",
                "name": "Veg Sandwich",
                "categoryName": "Snacks",
                "mealPeriod": "SNACKS",
                "dietary": "VEG",
                "price": 50,
                "totalOrdersCount": 25,
                "avgRating": 4.5,
            },
            {
                "itemId": "m2",
                "name": "Chicken Wrap",
                "categoryName": "Wraps",
                "mealPeriod": "LUNCH",
                "dietary": "NON_VEG",
                "price": 90,
                "totalOrdersCount": 40,
            },
        ]
        # Cold start + VEG preference should exclude NON_VEG
        cold = self.client.post(
            "/recommendations",
            json={
                "mealPeriod": "SNACKS",
                "dietaryPreferences": ["VEG"],
                "availableItems": items,
                "userHistory": [],
            },
        )
        self.assertEqual(cold.status_code, 200)
        cold_data = cold.json()
        self.assertEqual(cold_data["strategy"], "COLD_START_POPULARITY")
        self.assertEqual(len(cold_data["sections"]["recommendedForYou"]), 1)
        self.assertEqual(cold_data["sections"]["recommendedForYou"][0]["itemId"], "m1")

        # Personalized
        pers = self.client.post(
            "/recommendations",
            json={
                "userId": "u1",
                "mealPeriod": "LUNCH",
                "availableItems": items,
                "userHistory": [
                    {"itemId": "m2", "categoryName": "Wraps", "orderCount": 4, "totalQty": 5, "daysSinceLastOrder": 1}
                ],
            },
        )
        self.assertEqual(pers.status_code, 200)
        self.assertEqual(pers.json()["strategy"], "PERSONALIZED_HISTORY")
        self.assertEqual(pers.json()["sections"]["frequentlyOrderedByYou"][0]["itemId"], "m2")

    def test_queue_predict_and_invalid_input(self):
        ok = self.client.post(
            "/queue-predict",
            json={
                "itemCount": 3,
                "totalPrepMinutes": 15.0,
                "activeKitchenTickets": 4,
                "kitchenCapacity": 4,
                "isAsap": True,
            },
        )
        self.assertEqual(ok.status_code, 200)
        data = ok.json()
        self.assertGreaterEqual(data["estimatedMinutes"], 5)
        self.assertNotIn("confidence", data)

        bad = self.client.post("/queue-predict", json={"itemCount": 0, "totalPrepMinutes": -1, "activeKitchenTickets": 0})
        self.assertEqual(bad.status_code, 422)


if __name__ == "__main__":
    unittest.main()
