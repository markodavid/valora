import base64

import pytest

def test_health_and_cities(client):
    assert client.get("/api/health").json()["status"] == "ok"
    cities = client.get("/api/cities").json()
    codes = {city["code"] for city in cities}
    assert codes == {"bogota", "cali", "funza", "indianapolis"}
    by_code = {city["code"]: city for city in cities}
    for colombian in ("bogota", "cali", "funza"):
        assert by_code[colombian]["currency"] == "COP"
        assert by_code[colombian]["area_unit"] == "sqm"
        assert by_code[colombian]["buy_cost_pct"] == 0.035
        assert by_code[colombian]["sell_cost_pct"] == 0.04
    assert by_code["indianapolis"]["currency"] == "USD"
    assert by_code["indianapolis"]["area_unit"] == "sqft"
    assert by_code["indianapolis"]["buy_cost_pct"] == 0.025


def test_login_rejects_bad_credentials(client):
    assert client.post("/api/auth/login", json={"email": "demo@valora.app", "password": "incorrecta"}).status_code == 401
    assert client.get("/api/estimates").status_code == 401


def test_register_creates_org_and_duplicate_email_conflict(client):
    payload = {
        "org_name": "Inmobiliaria Sur",
        "full_name": "Ana Ruiz",
        "email": "ana@sur.app",
        "password": "otra-clave-123",
    }
    response = client.post("/api/auth/register", json=payload)
    assert response.status_code == 201, response.text
    data = response.json()
    assert data["user"]["role"] == "admin"
    assert data["organization"]["name"] == "Inmobiliaria Sur"
    assert client.post("/api/auth/register", json=payload).status_code == 409


def test_sectors_include_catalog_average(client, demo_headers):
    response = client.get("/api/cities/bogota/sectors", headers=demo_headers)
    assert response.status_code == 200
    sectors = response.json()
    assert len(sectors) == 12
    chapinero = next(s for s in sectors if s["name"] == "Chapinero")
    assert chapinero["listing_count"] > 0
    assert chapinero["avg_price_m2"] > 0
    assert chapinero["price_per_local_unit"] == chapinero["avg_price_m2"]


def test_nearby_properties_sorted_and_filtered(client, demo_headers):
    params = {"city": "bogota", "lat": 4.648, "lng": -74.055, "radius_m": 1500, "property_type": "apartamento"}
    response = client.get("/api/properties/nearby", params=params, headers=demo_headers)
    assert response.status_code == 200
    data = response.json()
    assert data["total"] > 0
    distances = [item["distance_m"] for item in data["items"]]
    assert distances == sorted(distances)
    assert all(d <= 1500 for d in distances)
    assert all(item["property_type"] == "apartamento" for item in data["items"])
    first = data["items"][0]
    assert first["price_per_m2"] > 0
    assert first["area_unit"] == "sqm"
    assert first["sector_name"]


def test_create_estimate_bogota_and_history(client, demo_headers):
    payload = {
        "city_code": "bogota",
        "lat": 4.6480,
        "lng": -74.0550,
        "property_type": "apartamento",
        "area": 92,
        "rooms": 3,
        "bathrooms": 2,
        "parking": 1,
        "age_years": 12,
        "condition": "excelente",
        "paint": "recien_pintada",
        "bathroom_condition": "remodelados",
        "floors": 1,
        "patio": True,
        "stratum": 4,
        "label": "Apartamento prueba Chapinero",
    }
    response = client.post("/api/estimates", json=payload, headers=demo_headers)
    assert response.status_code == 201, response.text
    data = response.json()
    assert data["label"] == "Apartamento prueba Chapinero"
    assert data["sector_name"] == "Chapinero"
    result = data["result"]
    assert result["low"] <= result["estimate"] <= result["high"]
    assert result["comps_used"] >= 4
    assert result["breakdown"]
    assert result["comparables"]
    assert result["currency"] == "COP"
    assert result["area_unit"] == "sqm"
    assert result["sector"]["name"] == "Chapinero"
    assert result["warnings"] == [] or all(isinstance(w, str) for w in result["warnings"])

    # Riesgo, compra, venta e inversión
    assert result["market_value"] == result["estimate"]
    assert result["risk"]["geological"]["level"] == "bajo"
    assert result["risk"]["security"]["security_level"] == "alta"
    assert result["purchase_price"] < result["estimate"]
    assert result["purchase_low"] <= result["purchase_price"] <= result["purchase_high"]
    assert result["purchase_price"] == pytest.approx(result["estimate"] * (1 - result["risk"]["combined_discount_pct"] / 100), rel=0.01)
    assert result["sale_price"] > result["purchase_price"]
    investment = result["investment"]
    assert investment["verdict"] in ("comprar", "cautela", "no_comprar")
    assert investment["horizon_years"] == 3
    assert investment["annualized_return_pct"] == pytest.approx(
        ((investment["net_sale_proceeds"] / investment["total_investment"]) ** (1 / 3) - 1) * 100, abs=0.1
    )
    assert any(item["key"] == "geological_risk" for item in result["breakdown"])
    assert any(item["key"] == "security_risk" for item in result["breakdown"])

    history = client.get("/api/estimates", headers=demo_headers).json()
    summary = next(item for item in history if item["id"] == data["id"])
    assert summary["estimate"] == result["purchase_price"]
    assert summary["market_value"] == result["estimate"]
    assert summary["sale_price"] == result["sale_price"]
    assert summary["verdict"] == investment["verdict"]
    detail = client.get(f"/api/estimates/{data['id']}", headers=demo_headers)
    assert detail.status_code == 200
    assert detail.json()["result"]["estimate"] == result["estimate"]


def test_create_estimate_indianapolis_uses_sqft(client, demo_headers):
    payload = {
        "city_code": "indianapolis",
        "lat": 39.7684,
        "lng": -86.1581,
        "property_type": "single_family",
        "area": 1650,
        "rooms": 3,
        "bathrooms": 2,
        "parking": 2,
        "age_years": 30,
        "condition": "bueno",
        "paint": "buena",
        "bathroom_condition": "buenos",
        "floors": 1,
        "patio": True,
        "radius_m": 3000,
        "label": "Casa Downtown Indy",
    }
    response = client.post("/api/estimates", json=payload, headers=demo_headers)
    assert response.status_code == 201, response.text
    result = response.json()["result"]
    assert result["currency"] == "USD"
    assert result["area_unit"] == "sqft"
    assert result["area_input"] == 1650
    assert result["low"] <= result["estimate"] <= result["high"]
    # ~USD 150-350 por ft² para Indianápolis
    assert 120 <= result["price_per_local_unit"] <= 400
    assert result["sector"]["name"]
    assert all(item["key"] != "stratum" for item in result["breakdown"])
    assert result["risk"]["security"]["level"] in ("alto", "medio", "bajo")
    assert result["purchase_price"] < result["market_value"]
    assert result["sale_price"] > result["purchase_price"]
    assert result["investment"]["verdict"] in ("comprar", "cautela", "no_comprar")
    assert result["investment"]["sell_cost_pct"] == 5.0

    # Horizonte de inversión configurable
    longer = client.post("/api/estimates", json={**payload, "horizon_years": 5}, headers=demo_headers)
    assert longer.status_code == 201, longer.text
    assert longer.json()["result"]["investment"]["horizon_years"] == 5
    assert longer.json()["result"]["sale_price"] > result["sale_price"]


def test_estimate_rejects_invalid_type_and_sector(client, demo_headers):
    payload = {
        "city_code": "bogota",
        "lat": 4.648,
        "lng": -74.055,
        "property_type": "single_family",
        "area": 90,
    }
    assert client.post("/api/estimates", json=payload, headers=demo_headers).status_code == 422
    payload["property_type"] = "apartamento"
    payload["sector_id"] = 999999
    assert client.post("/api/estimates", json=payload, headers=demo_headers).status_code == 422


def test_estimates_are_isolated_between_organizations(client, demo_headers, second_org_headers):
    demo_estimate = client.post(
        "/api/estimates",
        json={"city_code": "bogota", "lat": 4.648, "lng": -74.055, "property_type": "apartamento", "area": 80},
        headers=demo_headers,
    ).json()
    other_history = client.get("/api/estimates", headers=second_org_headers).json()
    assert all(item["id"] != demo_estimate["id"] for item in other_history)
    assert client.get(f"/api/estimates/{demo_estimate['id']}", headers=second_org_headers).status_code == 404


def test_sources_and_planned_scraper_rejected(client, demo_headers):
    sources = {source["code"]: source for source in client.get("/api/sources").json()}
    assert sources["fincaraiz"]["status"] == "live"
    assert sources["estately"]["status"] == "live"
    assert sources["metrocuadrado"]["status"] == "planned"
    response = client.post(
        "/api/scraping/run",
        json={"source": "metrocuadrado", "city_code": "bogota", "limit": 10, "pages": 1},
        headers=demo_headers,
    )
    assert response.status_code == 400
    assert "no tiene extracción automática activa" in response.json()["detail"]
    response = client.post(
        "/api/scraping/run",
        json={"source": "fincaraiz", "city_code": "indianapolis", "limit": 10, "pages": 1},
        headers=demo_headers,
    )
    assert response.status_code == 400


def test_csv_import_creates_private_comparables_and_validates_rows(client, demo_headers, second_org_headers):
    csv_content = (
        "titulo,tipo,precio,area,habitaciones,banos,parqueaderos,antiguedad,estado,pintura,estado_banos,pisos,patio,estrato,lat,lng,barrio\n"
        "Apartamento importado de prueba,apartamento,610000000,88,3,2,1,8,excelente,recien_pintada,remodelados,1,si,4,4.6475,-74.0545,Chapinero\n"
        "Fila inválida,apartamento,sin-precio,80,2,1,0,5,bueno,buena,buenos,1,no,3,4.65,-74.05,Chapinero\n"
    )
    response = client.post(
        "/api/comparables/import",
        params={"city_code": "bogota"},
        files={"file": ("comparables.csv", csv_content.encode("utf-8"), "text/csv")},
        headers=demo_headers,
    )
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["total_rows"] == 2
    assert result["created"] == 1
    assert result["skipped"] == 1
    assert result["errors"] and "Fila 3" in result["errors"][0]

    # La organización dueña ve el comparable importado; otra organización no.
    demo_items = client.get("/api/properties", params={"city": "bogota", "source": "csv", "limit": 50}, headers=demo_headers).json()
    assert demo_items["total"] >= 1
    assert any(item["title"] == "Apartamento importado de prueba" and item["is_private"] for item in demo_items["items"])
    other_items = client.get("/api/properties", params={"city": "bogota", "source": "csv", "limit": 50}, headers=second_org_headers).json()
    assert all(item["title"] != "Apartamento importado de prueba" for item in other_items["items"])
    assert client.get(f"/api/properties/{demo_items['items'][0]['id']}", headers=second_org_headers).status_code == 404


def test_csv_template_download(client, demo_headers):
    response = client.get("/api/comparables/template", params={"city_code": "indianapolis"}, headers=demo_headers)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert "titulo,tipo,precio,area" in response.text


def test_org_members_flow_and_permissions(client, demo_headers, second_org_headers):
    org = client.get("/api/org", headers=demo_headers).json()
    assert org["name"] == "Inmobiliaria Demo"
    assert org["member_count"] >= 2

    new_member = client.post(
        "/api/org/members",
        json={"full_name": "Nuevo Agente", "email": "nuevo@valora.app", "password": "clave-agente-1", "role": "agent"},
        headers=demo_headers,
    )
    assert new_member.status_code == 201, new_member.text
    member_id = new_member.json()["id"]

    login = client.post("/api/auth/login", json={"email": "nuevo@valora.app", "password": "clave-agente-1"})
    assert login.status_code == 200
    agent_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    # Un agente no puede administrar miembros.
    assert client.get("/api/org/members", headers=agent_headers).status_code == 200
    forbidden = client.post(
        "/api/org/members",
        json={"full_name": "Otro", "email": "otro@valora.app", "password": "clave-agente-2", "role": "agent"},
        headers=agent_headers,
    )
    assert forbidden.status_code == 403

    deleted = client.delete(f"/api/org/members/{member_id}", headers=demo_headers)
    assert deleted.status_code == 204
    # La segunda organización no puede eliminar miembros de la demo (no pertenecen a su organización).
    assert client.delete("/api/org/members/1", headers=second_org_headers).status_code == 404


def test_risk_zones_and_assessment_endpoints(client, demo_headers):
    for code, min_zones in (("bogota", 12), ("cali", 10), ("funza", 8), ("indianapolis", 10)):
        response = client.get(f"/api/cities/{code}/risk-zones", headers=demo_headers)
        assert response.status_code == 200, response.text
        zones = response.json()
        assert len(zones) >= min_zones
        assert any(zone["kind"] == "geological" for zone in zones)
        assert any(zone["kind"] == "security" for zone in zones)
        for zone in zones:
            assert zone["geometry"]["type"] == "Polygon"
            assert zone["risk_level"] in ("alto", "medio", "bajo")

    # Siloé (Cali): influencia alta de la Falla de Cali y seguridad baja.
    risky = client.get("/api/risk/assess", params={"city": "cali", "lat": 3.435, "lng": -76.560}, headers=demo_headers).json()
    assert risky["geological"]["level"] == "alto"
    assert risky["geological"]["discount_pct"] == 12.0
    assert "Falla de Cali" in risky["geological"]["zone_name"]
    assert risky["security"]["security_level"] == "baja"
    assert risky["security"]["discount_pct"] == 9.0
    assert risky["combined_discount_pct"] == pytest.approx(19.92, abs=0.05)
    assert risky["risk_level"] == "alto"

    # Granada (Cali): fuera de fallas y con seguridad alta.
    safe = client.get("/api/risk/assess", params={"city": "cali", "lat": 3.451, "lng": -76.5325}, headers=demo_headers).json()
    assert safe["geological"]["level"] == "bajo"
    assert safe["security"]["security_level"] == "alta"
    assert safe["security"]["discount_pct"] == 0.0
    assert safe["combined_discount_pct"] == pytest.approx(2.0, abs=0.05)
    assert safe["risk_level"] == "bajo"

    # Fuera de las fallas de Funza pero con seguridad media.
    funza = client.get("/api/risk/assess", params={"city": "funza", "lat": 4.730, "lng": -74.215}, headers=demo_headers).json()
    assert funza["geological"]["level"] == "bajo"
    assert funza["security"]["security_level"] == "media"
    assert funza["combined_discount_pct"] == pytest.approx(5.92, abs=0.05)


def test_estimates_cali_funza_and_lots(client, demo_headers):
    base = {
        "rooms": 3,
        "bathrooms": 2,
        "parking": 1,
        "age_years": 10,
        "condition": "excelente",
        "paint": "recien_pintada",
        "bathroom_condition": "remodelados",
        "floors": 1,
        "patio": True,
        "stratum": 5,
        "horizon_years": 3,
    }
    cali_safe = client.post(
        "/api/estimates",
        json={**base, "city_code": "cali", "lat": 3.4510, "lng": -76.5325, "property_type": "apartamento", "area": 90},
        headers=demo_headers,
    )
    assert cali_safe.status_code == 201, cali_safe.text
    safe_result = cali_safe.json()["result"]
    assert cali_safe.json()["city_code"] == "cali"
    assert safe_result["sector"]["name"] == "Granada"
    assert safe_result["risk"]["risk_level"] == "bajo"
    assert safe_result["purchase_price"] < safe_result["market_value"]
    assert safe_result["sale_price"] > safe_result["purchase_price"]

    # Siloé: riesgo geológico alto + seguridad baja -> mayor descuento y veredicto desfavorable.
    cali_risky = client.post(
        "/api/estimates",
        json={**base, "city_code": "cali", "lat": 3.4350, "lng": -76.5600, "property_type": "casa", "area": 150, "stratum": 2},
        headers=demo_headers,
    )
    assert cali_risky.status_code == 201, cali_risky.text
    risky_result = cali_risky.json()["result"]
    assert risky_result["risk"]["risk_level"] == "alto"
    assert risky_result["risk"]["combined_discount_pct"] > 19
    assert risky_result["purchase_price"] / risky_result["market_value"] == pytest.approx(0.80, abs=0.01)
    assert risky_result["investment"]["verdict"] != "comprar"
    assert risky_result["investment"]["required_return_pct"] > safe_result["investment"]["required_return_pct"]
    assert any("Riesgo geológico alto" in warning for warning in risky_result["warnings"])

    # Lote en Funza: solo se ajusta por área + riesgo, sin atributos de acabados.
    funza_lot = client.post(
        "/api/estimates",
        json={"city_code": "funza", "lat": 4.7080, "lng": -74.2180, "property_type": "lote", "area": 300, "horizon_years": 3},
        headers=demo_headers,
    )
    assert funza_lot.status_code == 201, funza_lot.text
    lot_result = funza_lot.json()["result"]
    breakdown_keys = [item["key"] for item in lot_result["breakdown"]]
    assert breakdown_keys == ["area", "geological_risk", "security_risk"]
    assert lot_result["risk"]["geological"]["level"] == "medio"
    assert lot_result["purchase_price"] == pytest.approx(
        lot_result["market_value"] * (1 - lot_result["risk"]["combined_discount_pct"] / 100), rel=0.01
    )
    assert lot_result["investment"]["verdict"] in ("comprar", "cautela", "no_comprar")
    assert funza_lot.json()["label"].startswith("Lote")
    assert lot_result["comparables"] and all(item["property_type"] == "lote" for item in lot_result["comparables"])

    # Lote en Bogotá con CSV de la organización como comparables
    bogota_lot = client.post(
        "/api/estimates",
        json={"city_code": "bogota", "lat": 4.6480, "lng": -74.0550, "property_type": "lote", "area": 280},
        headers=demo_headers,
    )
    assert bogota_lot.status_code == 201, bogota_lot.text
    assert bogota_lot.json()["result"]["breakdown"][0]["key"] == "area"

    # Indianapolis también admite lotes
    indy_lot = client.post(
        "/api/estimates",
        json={"city_code": "indianapolis", "lat": 39.7684, "lng": -86.1581, "property_type": "lote", "area": 9000},
        headers=demo_headers,
    )
    assert indy_lot.status_code == 201, indy_lot.text
    indy_result = indy_lot.json()["result"]
    assert [item["key"] for item in indy_result["breakdown"]] == ["area", "geological_risk", "security_risk"]
    assert indy_result["currency"] == "USD"


def test_final_purchase_price_reassesses_business_and_persists(client, demo_headers, second_org_headers):
    payload = {
        "city_code": "bogota",
        "lat": 4.6480,
        "lng": -74.0550,
        "property_type": "apartamento",
        "area": 92,
        "rooms": 3,
        "bathrooms": 2,
        "parking": 1,
        "age_years": 12,
        "condition": "bueno",
        "paint": "buena",
        "bathroom_condition": "buenos",
        "floors": 1,
        "patio": False,
        "stratum": 4,
        "horizon_years": 3,
        "label": "Estimación precio final",
    }
    created = client.post("/api/estimates", json=payload, headers=demo_headers)
    assert created.status_code == 201, created.text
    estimate = created.json()
    estimate_id = estimate["id"]
    result = estimate["result"]
    recommended = result["purchase_price"]
    base_inv = result["investment"]
    assert result["final_purchase_price"] == recommended
    assert base_inv["purchase_price"] == recommended
    assert base_inv["recommended_purchase_price"] == recommended
    sale_price = result["sale_price"]
    rank = {"no_comprar": 0, "cautela": 1, "comprar": 2}

    # Bajar el precio final de compra mejora utilidad y retorno, sin tocar el precio de venta
    cheaper_price = round(recommended * 0.75, -5)
    cheaper = client.patch(
        f"/api/estimates/{estimate_id}/final-price",
        json={"final_purchase_price": cheaper_price},
        headers=demo_headers,
    )
    assert cheaper.status_code == 200, cheaper.text
    cheap_result = cheaper.json()["result"]
    cheap_inv = cheap_result["investment"]
    assert cheap_result["purchase_price"] == recommended  # recomendado intacto
    assert cheap_result["final_purchase_price"] == cheaper_price
    assert cheap_result["sale_price"] == sale_price
    assert cheap_inv["purchase_price"] == cheaper_price
    assert cheap_inv["recommended_purchase_price"] == recommended
    assert cheap_inv["price_vs_recommended_pct"] == pytest.approx(-25.0, abs=0.2)
    assert cheap_inv["total_investment"] == pytest.approx(cheaper_price * 1.035, rel=1e-6)
    assert cheap_inv["net_profit"] > base_inv["net_profit"]
    assert cheap_inv["annualized_return_pct"] > base_inv["annualized_return_pct"]
    assert rank[cheap_inv["verdict"]] >= rank[base_inv["verdict"]]
    assert cheap_inv["required_return_pct"] == base_inv["required_return_pct"]
    assert cheap_inv["break_even_purchase_price"] == base_inv["break_even_purchase_price"]

    # Subir el precio final por encima del recomendado empeora el negocio
    expensive_price = round(recommended * 1.30, -5)
    expensive = client.patch(
        f"/api/estimates/{estimate_id}/final-price",
        json={"final_purchase_price": expensive_price},
        headers=demo_headers,
    )
    assert expensive.status_code == 200, expensive.text
    exp_result = expensive.json()["result"]
    exp_inv = exp_result["investment"]
    assert exp_result["sale_price"] == sale_price
    assert exp_inv["purchase_price"] == expensive_price
    assert exp_inv["net_profit"] < base_inv["net_profit"]
    assert exp_inv["annualized_return_pct"] < base_inv["annualized_return_pct"]
    assert exp_inv["price_vs_recommended_pct"] == pytest.approx(30.0, abs=0.2)
    assert rank[exp_inv["verdict"]] <= rank[base_inv["verdict"]]

    # Persistencia en el detalle y en el historial
    detail = client.get(f"/api/estimates/{estimate_id}", headers=demo_headers)
    assert detail.status_code == 200
    assert detail.json()["result"]["final_purchase_price"] == expensive_price
    assert detail.json()["result"]["investment"]["verdict"] == exp_inv["verdict"]
    history = client.get("/api/estimates", headers=demo_headers).json()
    summary = next(item for item in history if item["id"] == estimate_id)
    assert summary["final_purchase_price"] == expensive_price
    assert summary["estimate"] == recommended
    assert summary["verdict"] == exp_inv["verdict"]

    # Crear directamente con un precio final personalizado
    custom = client.post("/api/estimates", json={**payload, "final_purchase_price": cheaper_price}, headers=demo_headers)
    assert custom.status_code == 201, custom.text
    custom_result = custom.json()["result"]
    assert custom_result["final_purchase_price"] == cheaper_price
    assert custom_result["investment"]["purchase_price"] == cheaper_price
    assert custom_result["sale_price"] == sale_price

    # Validaciones y aislamiento por organización
    assert client.patch(
        f"/api/estimates/{estimate_id}/final-price", json={"final_purchase_price": 0}, headers=demo_headers
    ).status_code == 422
    assert client.patch(
        f"/api/estimates/{estimate_id}/final-price", json={"final_purchase_price": cheaper_price}, headers=second_org_headers
    ).status_code == 404
    assert client.patch(
        "/api/estimates/999999/final-price", json={"final_purchase_price": cheaper_price}, headers=demo_headers
    ).status_code == 404


PNG_1X1 = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
PDF_SAMPLE = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"


def _create_basic_estimate(client, headers, *, label="Proyecto de prueba", city="bogota"):
    payload = {
        "city_code": city,
        "lat": 4.6480,
        "lng": -74.0550,
        "property_type": "apartamento",
        "area": 92,
        "rooms": 3,
        "bathrooms": 2,
        "parking": 1,
        "age_years": 12,
        "condition": "bueno",
        "paint": "buena",
        "bathroom_condition": "buenos",
        "floors": 1,
        "patio": False,
        "stratum": 4,
        "horizon_years": 3,
        "label": label,
    }
    response = client.post("/api/estimates", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def test_renovations_update_investment_and_verdict(client, demo_headers, second_org_headers):
    estimate = _create_basic_estimate(client, demo_headers, label="Proyecto adecuaciones")
    estimate_id = estimate["id"]
    base_result = estimate["result"]
    base_inv = base_result["investment"]
    price = base_result["purchase_price"]
    sale_price = base_result["sale_price"]

    # Lista vacía inicial
    empty = client.get(f"/api/estimates/{estimate_id}/renovations", headers=demo_headers)
    assert empty.status_code == 200
    assert empty.json()["items"] == [] and empty.json()["total"] == 0

    # Registrar primera compra de adecuación (pintura)
    first = client.post(
        f"/api/estimates/{estimate_id}/renovations",
        json={
            "description": "Pintura general interior",
            "category": "pintura",
            "supplier": "Pinturas del Norte SAS",
            "amount": 6_000_000,
            "purchase_date": "2026-12-01",
            "status": "comprado",
            "notes": "Incluye estuco y dos manos",
        },
        headers=demo_headers,
    )
    assert first.status_code == 201, first.text
    data = first.json()
    assert data["count"] == 1 and data["total"] == 6_000_000
    assert data["items"][0]["description"] == "Pintura general interior"
    assert data["items"][0]["currency"] == "COP"
    assert data["estimate"]["result"]["investment"]["renovation_total"] == 6_000_000
    assert data["estimate"]["result"]["investment"]["total_investment"] == pytest.approx(
        base_inv["total_investment"] + 6_000_000, abs=1
    )
    assert data["estimate"]["result"]["investment"]["net_profit"] == pytest.approx(
        base_inv["net_profit"] - 6_000_000, abs=1
    )
    assert data["estimate"]["result"]["investment"]["purchase_price"] == price
    assert data["estimate"]["result"]["sale_price"] == sale_price

    # Segunda compra (baños, planeada)
    second = client.post(
        f"/api/estimates/{estimate_id}/renovations",
        json={"description": "Cambio de sanitarios y enchapes", "category": "banos", "amount": 4_500_000, "status": "planeado"},
        headers=demo_headers,
    )
    assert second.status_code == 201, second.text
    assert second.json()["count"] == 2 and second.json()["total"] == 10_500_000
    second_id = next(item["id"] for item in second.json()["items"] if item["category"] == "banos")
    first_id = next(item["id"] for item in second.json()["items"] if item["category"] == "pintura")

    # Editar la primera compra (ahora instalada y por 8 millones)
    updated = client.put(
        f"/api/estimates/{estimate_id}/renovations/{first_id}",
        json={
            "description": "Pintura general interior y exterior",
            "category": "pintura",
            "supplier": "Pinturas del Norte SAS",
            "amount": 8_000_000,
            "purchase_date": "2026-12-02",
            "status": "instalado",
            "notes": "",
        },
        headers=demo_headers,
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["total"] == 12_500_000
    edited = next(item for item in updated.json()["items"] if item["id"] == first_id)
    assert edited["status"] == "instalado" and edited["amount"] == 8_000_000 and edited["notes"] is None
    assert updated.json()["estimate"]["result"]["investment"]["renovation_total"] == 12_500_000

    # El slider de precio final conserva las adecuaciones al recalcular
    cheaper_price = round(price * 0.8, -5)
    with_new_price = client.patch(
        f"/api/estimates/{estimate_id}/final-price",
        json={"final_purchase_price": cheaper_price},
        headers=demo_headers,
    )
    assert with_new_price.status_code == 200, with_new_price.text
    new_inv = with_new_price.json()["result"]["investment"]
    assert new_inv["purchase_price"] == cheaper_price
    assert new_inv["renovation_total"] == 12_500_000
    assert new_inv["total_investment"] == pytest.approx(cheaper_price * 1.035 + 12_500_000, abs=1)

    # Eliminar la segunda compra deja solo la primera
    deleted = client.delete(f"/api/estimates/{estimate_id}/renovations/{second_id}", headers=demo_headers)
    assert deleted.status_code == 200, deleted.text
    assert deleted.json()["count"] == 1 and deleted.json()["total"] == 8_000_000
    final_inv = deleted.json()["estimate"]["result"]["investment"]
    assert final_inv["renovation_total"] == 8_000_000
    assert final_inv["total_investment"] == pytest.approx(cheaper_price * 1.035 + 8_000_000, abs=1)

    # Validaciones y aislamiento
    bad_category = client.post(
        f"/api/estimates/{estimate_id}/renovations",
        json={"description": "X", "category": "no_existe", "amount": 1000},
        headers=demo_headers,
    )
    assert bad_category.status_code == 422
    bad_amount = client.post(
        f"/api/estimates/{estimate_id}/renovations",
        json={"description": "X", "category": "otros", "amount": 0},
        headers=demo_headers,
    )
    assert bad_amount.status_code == 422
    assert client.get(f"/api/estimates/{estimate_id}/renovations", headers=second_org_headers).status_code == 404
    assert client.post(
        f"/api/estimates/{estimate_id}/renovations",
        json={"description": "X", "category": "otros", "amount": 1000},
        headers=second_org_headers,
    ).status_code == 404


def test_public_profile_photos_and_publish_flow(client, demo_headers, second_org_headers):
    estimate = _create_basic_estimate(client, demo_headers, label="Casa bonita en Chapinero")
    estimate_id = estimate["id"]
    suggested_price = estimate["result"]["sale_price"]

    profile_resp = client.get(f"/api/estimates/{estimate_id}/profile", headers=demo_headers)
    assert profile_resp.status_code == 200, profile_resp.text
    profile = profile_resp.json()
    slug = profile["slug"]
    assert profile["is_published"] is False
    assert profile["public_path"] == f"/p/{slug}"
    assert profile["suggested_price"] == suggested_price
    assert profile["photos"] == []
    assert profile["contact_email"] == "demo@valora.app"

    # Sin publicar, el perfil público no existe
    assert client.get(f"/api/public/profiles/{slug}").status_code == 404

    # Editar datos del perfil (aún borrador)
    patched = client.patch(
        f"/api/estimates/{estimate_id}/profile",
        json={
            "headline": "Apartamento remodelado en Chapinero",
            "description": "Luminoso, cerca al Parque de los Hippies.",
            "price_override": 915_000_000,
            "contact_name": "Laura Gómez",
            "contact_phone": "+57 300 123 4567",
            "contact_email": "ventas@inmobiliaria-demo.co",
        },
        headers=demo_headers,
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["headline"] == "Apartamento remodelado en Chapinero"
    assert patched.json()["price_override"] == 915_000_000
    assert client.patch(
        f"/api/estimates/{estimate_id}/profile", json={"headline": "   "}, headers=demo_headers
    ).status_code == 422

    # Subir fotos
    first_photo = client.post(
        f"/api/estimates/{estimate_id}/profile/photos",
        files={"file": ("fachada.png", PNG_1X1, "image/png")},
        headers=demo_headers,
    )
    assert first_photo.status_code == 201, first_photo.text
    assert len(first_photo.json()["photos"]) == 1
    second_photo = client.post(
        f"/api/estimates/{estimate_id}/profile/photos",
        files={"file": ("sala.png", PNG_1X1, "image/png")},
        headers=demo_headers,
    )
    assert second_photo.status_code == 201, second_photo.text
    photos = second_photo.json()["photos"]
    assert len(photos) == 2
    first_photo_id, second_photo_id = photos[0]["id"], photos[1]["id"]
    assert photos[0]["url_path"].startswith(f"/api/public/profiles/{slug}/photos/")
    assert client.post(
        f"/api/estimates/{estimate_id}/profile/photos",
        files={"file": ("virus.exe", b"MZ", "application/octet-stream")},
        headers=demo_headers,
    ).status_code == 400

    # Cambiar portada
    cover = client.post(f"/api/profile/photos/{second_photo_id}/cover", headers=demo_headers)
    assert cover.status_code == 200, cover.text
    assert cover.json()["photos"][0]["id"] == second_photo_id

    # Vista previa del propietario (autenticada) disponible incluso en borrador; otras org no
    owner_content = client.get(f"/api/profile/photos/{first_photo_id}/content", headers=demo_headers)
    assert owner_content.status_code == 200 and owner_content.content == PNG_1X1
    assert client.get(f"/api/profile/photos/{first_photo_id}/content", headers=second_org_headers).status_code == 404
    assert client.get(f"/api/public/profiles/{slug}/photos/{first_photo_id}").status_code == 404

    # Publicar
    published = client.patch(f"/api/estimates/{estimate_id}/profile", json={"is_published": True}, headers=demo_headers)
    assert published.status_code == 200 and published.json()["is_published"] is True

    public = client.get(f"/api/public/profiles/{slug}")
    assert public.status_code == 200, public.text
    pub = public.json()
    assert pub["headline"] == "Apartamento remodelado en Chapinero"
    assert pub["price"] == 915_000_000 and pub["price_is_estimated"] is False
    assert pub["currency"] == "COP"
    assert pub["city_name"] == "Bogotá" and pub["sector_name"] == "Chapinero"
    assert "Chapinero" in pub["location_label"]
    assert pub["organization_name"] == "Inmobiliaria Demo"
    assert pub["contact_phone"] == "+57 300 123 4567"
    assert [p["id"] for p in pub["photos"]] == [second_photo_id, first_photo_id]
    assert pub["photos"][0]["is_cover"] is True
    assert pub["property_type"] == "apartamento" and pub["area_input"] == 92
    # No se filtran datos internos
    assert "investment" not in pub and "result" not in pub and "legal_documents" not in pub

    # Foto pública accesible solo con perfil publicado
    photo_public = client.get(f"/api/public/profiles/{slug}/photos/{first_photo_id}")
    assert photo_public.status_code == 200
    assert photo_public.headers["content-type"].startswith("image/png")
    assert photo_public.content == PNG_1X1

    # Precio sin override usa el precio de venta estimado
    cleared = client.patch(f"/api/estimates/{estimate_id}/profile", json={"price_override": None}, headers=demo_headers)
    assert cleared.status_code == 200 and cleared.json()["price_override"] is None
    pub2 = client.get(f"/api/public/profiles/{slug}").json()
    assert pub2["price"] == suggested_price and pub2["price_is_estimated"] is True

    # Despublicar oculta perfil y fotos
    client.patch(f"/api/estimates/{estimate_id}/profile", json={"is_published": False}, headers=demo_headers)
    assert client.get(f"/api/public/profiles/{slug}").status_code == 404
    assert client.get(f"/api/public/profiles/{slug}/photos/{first_photo_id}").status_code == 404
    client.patch(f"/api/estimates/{estimate_id}/profile", json={"is_published": True}, headers=demo_headers)

    # Eliminar foto
    removed = client.delete(f"/api/profile/photos/{first_photo_id}", headers=demo_headers)
    assert removed.status_code == 200 and len(removed.json()["photos"]) == 1
    assert client.get(f"/api/public/profiles/{slug}/photos/{first_photo_id}").status_code == 404

    # Aislamiento entre organizaciones
    assert client.get(f"/api/estimates/{estimate_id}/profile", headers=second_org_headers).status_code == 404
    assert client.patch(
        f"/api/estimates/{estimate_id}/profile", json={"is_published": False}, headers=second_org_headers
    ).status_code == 404
    assert client.delete(f"/api/profile/photos/{second_photo_id}", headers=second_org_headers).status_code == 404


def test_legal_documents_upload_download_update_delete(client, demo_headers, second_org_headers):
    estimate = _create_basic_estimate(client, demo_headers, label="Proyecto jurídico")
    estimate_id = estimate["id"]

    assert client.get(f"/api/estimates/{estimate_id}/legal-documents", headers=demo_headers).json() == []

    # Documento con archivo PDF
    created = client.post(
        f"/api/estimates/{estimate_id}/legal-documents",
        data={
            "title": "Escritura pública 245",
            "doc_type": "Escritura pública",
            "status": "firmado",
            "issued_at": "2026-11-20",
            "notes": "Notaría 12 de Bogotá",
            "external_url": "",
        },
        files={"file": ("escritura_245.pdf", PDF_SAMPLE, "application/pdf")},
        headers=demo_headers,
    )
    assert created.status_code == 201, created.text
    doc = created.json()
    assert doc["title"] == "Escritura pública 245"
    assert doc["status"] == "firmado"
    assert doc["issued_at"] == "2026-11-20"
    assert doc["has_file"] is True and doc["file_name"] == "escritura_245.pdf"
    assert doc["file_size"] == len(PDF_SAMPLE)
    doc_id = doc["id"]

    # Documento solo con enlace externo
    linked = client.post(
        f"/api/estimates/{estimate_id}/legal-documents",
        data={
            "title": "Certificado de tradición",
            "doc_type": "Certificado de tradición y libertad",
            "status": "pendiente",
            "external_url": "https://example.com/certificado.pdf",
        },
        headers=demo_headers,
    )
    assert linked.status_code == 201, linked.text
    linked_doc = linked.json()
    assert linked_doc["has_file"] is False and linked_doc["external_url"].startswith("https://")
    linked_id = linked_doc["id"]

    listing = client.get(f"/api/estimates/{estimate_id}/legal-documents", headers=demo_headers).json()
    assert {item["id"] for item in listing} == {doc_id, linked_id}
    assert client.get(f"/api/estimates/{estimate_id}/legal-documents", headers=second_org_headers).status_code == 404

    # Descarga autenticada y aislamiento
    download = client.get(f"/api/legal-documents/{doc_id}/download", headers=demo_headers)
    assert download.status_code == 200
    assert download.content == PDF_SAMPLE
    assert "escritura_245.pdf" in download.headers.get("content-disposition", "")
    assert client.get(f"/api/legal-documents/{doc_id}/download", headers=second_org_headers).status_code == 404

    # Actualizar estado/notas y reemplazar archivo
    new_pdf = PDF_SAMPLE + b"% updated"
    patched = client.patch(
        f"/api/legal-documents/{doc_id}",
        data={
            "title": "Escritura pública 245 (radicada)",
            "status": "radicado",
            "notes": "Radicada en oficina de registro",
        },
        files={"file": ("escritura_245_radicada.pdf", new_pdf, "application/pdf")},
        headers=demo_headers,
    )
    assert patched.status_code == 200, patched.text
    patched_doc = patched.json()
    assert patched_doc["status"] == "radicado"
    assert patched_doc["title"].endswith("(radicada)")
    assert patched_doc["file_name"] == "escritura_245_radicada.pdf"
    assert client.get(f"/api/legal-documents/{doc_id}/download", headers=demo_headers).content == new_pdf

    # Validaciones
    assert client.post(
        f"/api/estimates/{estimate_id}/legal-documents",
        data={"title": "Mal archivo", "doc_type": "Otro"},
        files={"file": ("malware.exe", b"MZ", "application/octet-stream")},
        headers=demo_headers,
    ).status_code == 400
    assert client.post(
        f"/api/estimates/{estimate_id}/legal-documents",
        data={"title": "Estado inválido", "doc_type": "Otro", "status": "inventado"},
        headers=demo_headers,
    ).status_code == 422
    assert client.post(
        f"/api/estimates/{estimate_id}/legal-documents",
        data={"title": "URL inválida", "doc_type": "Otro", "external_url": "javascript:alert(1)"},
        headers=demo_headers,
    ).status_code == 422

    # Aislamiento en actualizar / eliminar
    assert client.patch(f"/api/legal-documents/{doc_id}", data={"status": "firmado"}, headers=second_org_headers).status_code == 404
    assert client.delete(f"/api/legal-documents/{doc_id}", headers=second_org_headers).status_code == 404

    # Eliminar
    deleted = client.delete(f"/api/legal-documents/{doc_id}", headers=demo_headers)
    assert deleted.status_code == 204
    assert client.get(f"/api/legal-documents/{doc_id}/download", headers=demo_headers).status_code == 404
    remaining = client.get(f"/api/estimates/{estimate_id}/legal-documents", headers=demo_headers).json()
    assert [item["id"] for item in remaining] == [linked_id]


def _fresh_org_headers(client, prefix="org"):
    import uuid

    email = f"{prefix}-{uuid.uuid4().hex[:8]}@valora.app"
    response = client.post(
        "/api/auth/register",
        json={"org_name": f"Org {prefix}", "full_name": "Test User", "email": email, "password": "clave-segura-123"},
    )
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_lifecycle_purchase_sell_reopen_and_portfolio(client):
    headers = _fresh_org_headers(client, "lifecycle")
    other = _fresh_org_headers(client, "otra")

    # Portafolio vacío al inicio
    empty = client.get("/api/portfolio", headers=headers)
    assert empty.status_code == 200, empty.text
    assert empty.json()["counts"] == {"all": 0, "analisis": 0, "comprado": 0, "vendido": 0}
    assert empty.json()["items"] == []
    assert empty.json()["stats"]["realized_roi_pct"] is None

    estimate = _create_basic_estimate(client, headers, label="Casa ciclo de vida")
    estimate_id = estimate["id"]
    recommended = estimate["result"]["purchase_price"]
    # Ajustar precio final de compra antes de comprar (80% del recomendado)
    custom_price = round(recommended * 0.8, -5)
    priced = client.patch(f"/api/estimates/{estimate_id}/final-price", json={"final_purchase_price": custom_price}, headers=headers)
    assert priced.status_code == 200, priced.text
    assert priced.json()["status"] == "analisis"
    assert priced.json()["realized"] is None

    # No se puede vender antes de comprar
    premature = client.post(f"/api/estimates/{estimate_id}/sell", json={"sale_price": 600_000_000}, headers=headers)
    assert premature.status_code == 409

    # Fecha de compra futura rechazada
    assert client.post(
        f"/api/estimates/{estimate_id}/purchase", json={"purchase_date": "2099-01-01"}, headers=headers
    ).status_code == 422

    # Comprar
    bought = client.post(
        f"/api/estimates/{estimate_id}/purchase", json={"purchase_date": "2026-01-15"}, headers=headers
    )
    assert bought.status_code == 200, bought.text
    bought_data = bought.json()
    assert bought_data["status"] == "comprado"
    assert bought_data["purchased_at"] == "2026-01-15"
    assert bought_data["purchase_price_final"] == custom_price
    assert bought_data["sold_at"] is None and bought_data["realized"] is None

    # No se puede comprar dos veces ni cambiar el precio final tras comprar
    assert client.post(f"/api/estimates/{estimate_id}/purchase", json={}, headers=headers).status_code == 409
    assert client.patch(
        f"/api/estimates/{estimate_id}/final-price", json={"final_purchase_price": recommended}, headers=headers
    ).status_code == 409

    # Las adecuaciones sí se pueden registrar después de comprar
    renov = client.post(
        f"/api/estimates/{estimate_id}/renovations",
        json={"description": "Pintura y pisos", "category": "pintura", "amount": 10_000_000, "status": "instalado"},
        headers=headers,
    )
    assert renov.status_code == 201, renov.text
    assert renov.json()["estimate"]["result"]["investment"]["renovation_total"] == 10_000_000

    # Portafolio con un proyecto comprado
    portfolio = client.get("/api/portfolio", headers=headers).json()
    assert portfolio["counts"] == {"all": 1, "analisis": 0, "comprado": 1, "vendido": 0}
    assert portfolio["stats"]["active_investment"] == pytest.approx(custom_price * 1.035 + 10_000_000, abs=1)
    assert portfolio["stats"]["active_renovations"] == 10_000_000
    item = portfolio["items"][0]
    assert item["status"] == "comprado" and item["purchase_price_final"] == custom_price
    assert item["purchased_at"] == "2026-01-15" and item["realized_profit"] is None

    # Errores al vender: fecha anterior a la compra, fecha futura, precio inválido
    assert client.post(
        f"/api/estimates/{estimate_id}/sell", json={"sale_price": 700_000_000, "sale_date": "2025-12-31"}, headers=headers
    ).status_code == 422
    assert client.post(
        f"/api/estimates/{estimate_id}/sell", json={"sale_price": 700_000_000, "sale_date": "2099-01-01"}, headers=headers
    ).status_code == 422
    assert client.post(
        f"/api/estimates/{estimate_id}/sell", json={"sale_price": 0}, headers=headers
    ).status_code == 422

    # Vender con un precio real 8% superior al estimado
    estimated_sale = bought_data["result"]["sale_price"]
    actual_sale = round(estimated_sale * 1.08, -5)
    sold = client.post(
        f"/api/estimates/{estimate_id}/sell",
        json={"sale_price": actual_sale, "sale_date": "2026-12-15"},
        headers=headers,
    )
    assert sold.status_code == 200, sold.text
    sold_data = sold.json()
    realized = sold_data["realized"]
    assert sold_data["status"] == "vendido"
    assert sold_data["sold_at"] == "2026-12-15"
    assert sold_data["actual_sale_price"] == actual_sale
    assert realized["purchase_price"] == custom_price
    assert realized["renovation_total"] == 10_000_000
    assert realized["sale_price"] == actual_sale
    assert realized["total_investment"] == pytest.approx(custom_price * 1.035 + 10_000_000, abs=1)
    assert realized["sale_costs"] == pytest.approx(actual_sale * 0.04, abs=1)
    assert realized["net_profit"] == pytest.approx(actual_sale * 0.96 - (custom_price * 1.035 + 10_000_000), abs=1)
    assert realized["roi_pct"] == pytest.approx(realized["net_profit"] / realized["total_investment"] * 100, abs=0.05)
    assert realized["sale_vs_estimated_pct"] == pytest.approx(8.0, abs=0.2)
    assert realized["holding_days"] == 334
    assert realized["annualized_return_pct"] is not None
    assert realized["purchased_at"] == "2026-01-15" and realized["sold_at"] == "2026-12-15"

    # Un proyecto vendido queda congelado para adecuaciones y no se puede volver a vender
    assert client.post(
        f"/api/estimates/{estimate_id}/renovations",
        json={"description": "Extra", "category": "otros", "amount": 1_000_000},
        headers=headers,
    ).status_code == 409
    assert client.post(f"/api/estimates/{estimate_id}/sell", json={"sale_price": actual_sale}, headers=headers).status_code == 409

    # Portafolio con un proyecto vendido
    portfolio = client.get("/api/portfolio", headers=headers).json()
    assert portfolio["counts"] == {"all": 1, "analisis": 0, "comprado": 0, "vendido": 1}
    assert portfolio["stats"]["active_investment"] == 0
    assert portfolio["stats"]["realized_profit"] == pytest.approx(realized["net_profit"], abs=0.01)
    assert portfolio["stats"]["realized_investment"] == pytest.approx(realized["total_investment"], abs=0.01)
    assert portfolio["stats"]["realized_roi_pct"] == pytest.approx(realized["roi_pct"], abs=0.05)
    sold_item = portfolio["items"][0]
    assert sold_item["status"] == "vendido"
    assert sold_item["realized_profit"] == pytest.approx(realized["net_profit"], abs=0.01)
    assert sold_item["realized_roi_pct"] == pytest.approx(realized["roi_pct"], abs=0.05)
    assert sold_item["actual_sale_price"] == actual_sale

    # Filtros y búsqueda del portafolio + otro proyecto en análisis
    second = _create_basic_estimate(client, headers, label="Apartamento en análisis")
    assert second["status"] == "analisis"
    portfolio = client.get("/api/portfolio", headers=headers).json()
    assert portfolio["counts"] == {"all": 2, "analisis": 1, "comprado": 0, "vendido": 1}
    only_sold = client.get("/api/portfolio", params={"status": "vendido"}, headers=headers).json()
    assert [item["id"] for item in only_sold["items"]] == [estimate_id]
    only_analysis = client.get("/api/portfolio", params={"status": "analisis"}, headers=headers).json()
    assert [item["id"] for item in only_analysis["items"]] == [second["id"]]
    searched = client.get("/api/portfolio", params={"q": "análisis"}, headers=headers).json()
    assert [item["id"] for item in searched["items"]] == [second["id"]]
    # El historial acepta filtro por estado
    history_sold = client.get("/api/estimates", params={"status": "vendido"}, headers=headers).json()
    assert [item["id"] for item in history_sold] == [estimate_id]
    assert history_sold[0]["status"] == "vendido" and history_sold[0]["realized_profit"] == pytest.approx(realized["net_profit"], abs=0.01)

    # Reabrir venta: vuelve a comprado conservando la compra y las adecuaciones
    reopened_sale = client.post(f"/api/estimates/{estimate_id}/reopen", headers=headers)
    assert reopened_sale.status_code == 200, reopened_sale.text
    reopened_data = reopened_sale.json()
    assert reopened_data["status"] == "comprado"
    assert reopened_data["sold_at"] is None and reopened_data["actual_sale_price"] is None and reopened_data["realized"] is None
    assert reopened_data["purchased_at"] == "2026-01-15" and reopened_data["purchase_price_final"] == custom_price
    # Se pueden volver a editar adecuaciones
    assert client.post(
        f"/api/estimates/{estimate_id}/renovations",
        json={"description": "Detalle adicional", "category": "otros", "amount": 500_000},
        headers=headers,
    ).status_code == 201
    # Reabrir compra: vuelve a análisis y libera el precio final
    reopened_buy = client.post(f"/api/estimates/{estimate_id}/reopen", headers=headers)
    assert reopened_buy.status_code == 200, reopened_buy.text
    reopened_buy_data = reopened_buy.json()
    assert reopened_buy_data["status"] == "analisis"
    assert reopened_buy_data["purchased_at"] is None and reopened_buy_data["purchase_price_final"] is None
    assert client.patch(
        f"/api/estimates/{estimate_id}/final-price", json={"final_purchase_price": recommended}, headers=headers
    ).status_code == 200
    assert client.post(f"/api/estimates/{estimate_id}/reopen", headers=headers).status_code == 409

    # Aislamiento entre organizaciones
    assert client.post(f"/api/estimates/{estimate_id}/purchase", json={}, headers=other).status_code == 404
    assert client.post(f"/api/estimates/{estimate_id}/sell", json={"sale_price": 1_000_000}, headers=other).status_code == 404
    assert client.post(f"/api/estimates/{estimate_id}/reopen", headers=other).status_code == 404
    assert client.get("/api/portfolio", headers=other).json()["counts"]["all"] == 0
