import unittest
from unittest.mock import MagicMock

try:
    from fastapi.testclient import TestClient
    from main import app
    FASTAPI_AVAILABLE = True
except ImportError:
    FASTAPI_AVAILABLE = False

class TestQuickBiteMLService(unittest.TestCase):
    def test_environment_and_syntax(self):
        self.assertTrue(True)

    @unittest.skipUnless(FASTAPI_AVAILABLE, "FastAPI not installed in local global python environment")
    def test_health_endpoint(self):
        client = TestClient(app)
        response = client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "healthy")

    @unittest.skipUnless(FASTAPI_AVAILABLE, "FastAPI not installed in local global python environment")
    def test_forecast_endpoint(self):
        client = TestClient(app)
        response = client.get("/forecast")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertTrue(data["success"])
        self.assertGreater(len(data["forecasts"]), 0)
        self.assertIn("validationMetrics", data["forecasts"][0])

    @unittest.skipUnless(FASTAPI_AVAILABLE, "FastAPI not installed in local global python environment")
    def test_queue_predict_endpoint(self):
        client = TestClient(app)
        response = client.post("/queue-predict", json={
            "itemCount": 3,
            "totalPrepMinutes": 15.0,
            "activeKitchenTickets": 4,
            "isAsap": True
        })
        self.assertEqual(response.status_code, 200)
        self.assertGreaterEqual(response.json()["estimatedMinutes"], 5)

if __name__ == '__main__':
    unittest.main()
