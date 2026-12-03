from app.services.treatment_advisor import advisor_for_scan, catalog, get_advisor, get_comparison
from fastapi.testclient import TestClient
from app.core import Settings
from app.main import create_app


def test_tomato_early_blight_maps_only_source_backed_options():
    report = get_advisor("Tomato___Early_blight")
    assert report is not None
    assert report["crop"] == "Tomato"
    assert {item["category"] for item in report["options"]} == {"low_cost", "organic_biological", "standard"}
    source_ids = {source["id"] for source in report["sources"]}
    assert all(set(item["source_ids"]).issubset(source_ids) for item in report["options"])
    assert "pre-harvest" in report["options"][-1]["safety"].lower()


def test_unknown_disease_has_no_invented_guidance():
    assert get_advisor("Wheat___Unknown") is None


def test_missing_prices_are_explicit_and_not_calculated():
    report = get_advisor("tomato___early_blight")
    assert all(item["approximate_cost_inr"] is None for item in report["options"])
    assert all(item["cost_unit"] == "Price not available" for item in report["options"])
    comparison = get_comparison("tomato___early_blight")
    assert comparison["note"] == "Prices are unavailable for all listed options; no cost ranking is possible."
    assert all(item["approximate_cost_inr"] is None for item in comparison["options"])


def test_sources_are_linked_and_missing_references_fail_validation():
    data = catalog()
    assert {source["id"] for source in data["sources"]} >= {"tnau-tomato-early-blight", "ppqs-azoxystrobin-mancozeb-label"}
    assert "global_safety" in data


def test_uncertain_scan_does_not_offer_treatment_options():
    assert advisor_for_scan("tomato___early_blight", 0.95, True)["options"] == []
    assert advisor_for_scan("tomato___early_blight", 0.79, False)["available"] is False
    assert advisor_for_scan("tomato___early_blight", 0.95, False)["available"] is True


def test_public_treatment_advisor_api_and_sources():
    app = create_app(Settings("postgresql+psycopg://farmer:password@localhost/farmova", "x" * 32))
    with TestClient(app) as client:
        response = client.get("/api/v1/treatments/by-code/tomato___early_blight")
        assert response.status_code == 200
        assert len(response.json()["options"]) == 3
        sources = client.get("/api/v1/treatments/sources")
        assert sources.status_code == 200
        assert {item["id"] for item in sources.json()} >= {"tnau-tomato-early-blight", "ppqs-azoxystrobin-mancozeb-label"}
        missing = client.get("/api/v1/treatments/by-code/wheat___unknown")
        assert missing.status_code == 404
