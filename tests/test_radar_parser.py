import unittest
from scripts.parse_dgt_radars import parse_xml


class RadarParserTests(unittest.TestCase):
    def test_extracts_valid_location_and_does_not_invent_speed(self):
        xml = b"""<?xml version="1.0"?>
        <PredefinedLocationsPublication xmlns="http://datex2.eu/schema/3/">
          <predefinedLocationSet>
            <predefinedLocation>
              <predefinedLocationName>Radar de prueba</predefinedLocationName>
              <locationContainedInGroup>
                <pointByCoordinates>
                  <latitude>37.123456</latitude>
                  <longitude>-5.123456</longitude>
                </pointByCoordinates>
              </locationContainedInGroup>
            </predefinedLocation>
          </predefinedLocationSet>
        </PredefinedLocationsPublication>"""
        records = parse_xml(xml)
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["name"], "Radar de prueba")
        self.assertIsNone(records[0]["speedLimitKmh"])

    def test_rejects_empty_or_unrecognized_feed(self):
        with self.assertRaises(ValueError):
            parse_xml(b"<root><nothing/></root>")


if __name__ == "__main__":
    unittest.main()
