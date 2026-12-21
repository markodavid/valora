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
