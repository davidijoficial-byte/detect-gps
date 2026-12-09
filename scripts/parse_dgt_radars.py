#!/usr/bin/env python3
"""Parse DGT DATEX II predefined radar locations into a safe, normalized JSON file.

Only coordinates and identifiers are exported. DGT's radar feed describes
locations; it does not provide an enforceable speed limit for each radar.
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path


def local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1].split(":")[-1].lower()


def text_of(element: ET.Element) -> str:
    return " ".join((element.text or "").strip().split())


def descendants(element: ET.Element):
    return list(element.iter())


def first_value(element: ET.Element, names: set[str]) -> str | None:
    for child in descendants(element):
        if local_name(child.tag) in names:
            value = text_of(child)
            if value:
                return value
    return None


def parse_number(value: str | None) -> float | None:
    if value is None:
        return None
    try:
        return float(value.strip().replace(",", "."))
    except ValueError:
        return None


def parse_location(element: ET.Element) -> dict | None:
    nodes = descendants(element)
    latitude = longitude = None

    # DATEX II PointByCoordinates contains latitude and longitude as a pair.
    for node in nodes:
        if local_name(node.tag) not in {"pointbycoordinates", "pointcoordinates"}:
            continue
        lat = parse_number(first_value(node, {"latitude"}))
        lon = parse_number(first_value(node, {"longitude"}))
        if lat is not None and lon is not None:
            latitude, longitude = lat, lon
            break

    # Some national profiles place the coordinate elements directly below
    # a location subtree. Accept this only when both values are present.
    if latitude is None or longitude is None:
        latitude = parse_number(first_value(element, {"latitude"}))
        longitude = parse_number(first_value(element, {"longitude"}))

    if latitude is None or longitude is None:
        return None
    # Spain mainland, Balearics, Canaries, Ceuta and Melilla broad bounds.
    if not (27.0 <= latitude <= 44.8 and -19.5 <= longitude <= 5.5):
        return None

    name = first_value(element, {"locationname", "predefinedlocationname", "name"})
    ref = first_value(element, {"predefinedlocationreference", "locationreference"})
    if ref is None:
        for node in nodes:
            if local_name(node.tag) in {"predefinedlocationreference", "locationreference"}:
                ref = node.attrib.get("id") or node.attrib.get("idref")
                if ref:
                    break

    return {
        "id": ref or hashlib.sha1(f"{latitude:.6f},{longitude:.6f}".encode()).hexdigest()[:16],
        "name": name or "Radar fijo DGT",
        "type": "fixed",
        "latitude": round(latitude, 6),
        "longitude": round(longitude, 6),
        "speedLimitKmh": None,
        "source": "DGT",
    }


def parse_xml(xml_bytes: bytes) -> list[dict]:
    root = ET.fromstring(xml_bytes)
    locations = []
    for node in root.iter():
        if local_name(node.tag) == "predefinedlocation":
            record = parse_location(node)
            if record:
                locations.append(record)

    unique = {}
    for item in locations:
        key = (item["latitude"], item["longitude"])
        unique[key] = item
    result = sorted(unique.values(), key=lambda item: (item["latitude"], item["longitude"]))
    if not result:
        raise ValueError(
            "No se han encontrado ubicaciones DATEX II con pares latitud/longitud válidos. "
            "No se generará una base vacía ni se activarán avisos."
        )
    return result


def main() -> int:
    if len(sys.argv) != 3:
        print("Uso: parse_dgt_radars.py entrada.xml salida.json", file=sys.stderr)
        return 2
    source = Path(sys.argv[1])
    target = Path(sys.argv[2])
    data = parse_xml(source.read_bytes())
    payload = {
        "schemaVersion": 1,
        "source": "Dirección General de Tráfico (DGT), DATEX II",
        "sourceFile": source.name,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "coverage": "Red estatal; excluye Cataluña y País Vasco",
        "radarCount": len(data),
        "records": data,
        "notice": "La fuente publica ubicaciones, no límites de velocidad por radar.",
    }
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Importados {len(data)} radares con coordenadas válidas.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (ET.ParseError, OSError, ValueError) as error:
        print(f"ERROR: {error}", file=sys.stderr)
        raise SystemExit(1)
