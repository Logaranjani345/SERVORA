import hashlib
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from models.service import (  # noqa: E402
    DEFAULT_CATEGORIES,
    SERVICE_CATALOG,
    sanitize_service_doc,
    service_booking_error,
    validate_service_payload,
)


class ServiceCatalogTests(unittest.TestCase):
    def test_catalog_has_all_categories_and_unique_positive_inr_services(self):
        self.assertEqual(len(DEFAULT_CATEGORIES), 16)
        services = [item for category in SERVICE_CATALOG["categories"] for item in category["services"]]
        self.assertEqual(len(services), 78)
        self.assertEqual(len({item["name"] for item in services}), len(services))
        self.assertTrue(all(isinstance(item["price_inr"], (int, float)) and item["price_inr"] > 0 for item in services))

    def test_every_catalog_service_has_a_distinct_local_photo(self):
        project_root = Path(__file__).resolve().parents[2]
        services = [item for category in SERVICE_CATALOG["categories"] for item in category["services"]]
        image_urls = [item["image_url"] for item in services]
        self.assertEqual(len(image_urls), 78)
        self.assertEqual(len(set(image_urls)), len(image_urls))

        image_hashes = set()
        for image_url in image_urls:
            image_path = project_root / image_url.lstrip("/").replace("/", "\\")
            self.assertTrue(image_path.is_file(), image_url)
            image_bytes = image_path.read_bytes()
            self.assertTrue(image_bytes.startswith(b"RIFF") and image_bytes[8:12] == b"WEBP", image_url)
            image_hashes.add(hashlib.sha256(image_bytes).hexdigest())
        self.assertEqual(len(image_hashes), len(image_urls))

    def test_service_validation_requires_positive_inr_and_event_quotes(self):
        base = {
            "title": "Drain Cleaning",
            "category_slug": "plumbing",
            "description": "Professional household drain cleaning service.",
            "price": 399,
            "duration_minutes": 60,
            "service_area": "Bengaluru",
            "availability_days": ["Mon", "Wed"],
            "time_slots": ["09:00"],
        }
        cleaned, error = validate_service_payload(base)
        self.assertIsNone(error)
        self.assertEqual(cleaned["currency"], "INR")

        with_uploaded_image, error = validate_service_payload(
            {**base, "images": ["/uploads/service-photo.webp"]}
        )
        self.assertIsNone(error)
        self.assertEqual(with_uploaded_image["image_url"], "/uploads/service-photo.webp")

        invalid_price, error = validate_service_payload({**base, "price": 0})
        self.assertIsNone(invalid_price)
        self.assertIsNotNone(error)

        event_payload = {
            **base,
            "title": "Birthday Party Planning",
            "category_slug": "events-and-celebrations",
            "pricing_type": "quote",
        }
        event_service, error = validate_service_payload(event_payload)
        self.assertIsNone(error)
        self.assertEqual(event_service["pricing_type"], "quote")

        invalid_quote, error = validate_service_payload({**base, "pricing_type": "quote"})
        self.assertIsNone(invalid_quote)
        self.assertIsNotNone(error)

    def test_healthcare_requires_admin_verified_credentials_before_booking(self):
        service = {
            "category_slug": "healthcare-services",
            "currency": "INR",
            "price": 499,
        }
        unverified_merchant = {
            "healthcare_credentials_verified": False,
            "professional_credentials": [{"name": "Doctor", "issuing_body": "Unverified"}],
        }
        self.assertIsNotNone(service_booking_error(service, unverified_merchant))
        self.assertIsNone(
            service_booking_error(
                service,
                {
                    "healthcare_credentials_verified": True,
                    "professional_credentials": [{"name": "MBBS", "issuing_body": "Medical Council"}],
                },
            )
        )
        public_service = sanitize_service_doc(
            {"_id": "service-1", **service, "images": ["/uploads/healthcare.webp"]},
            {"_id": "merchant-1", **unverified_merchant},
        )
        self.assertEqual(public_service["merchant"]["professional_credentials"], [])
        self.assertEqual(public_service["image_url"], "/uploads/healthcare.webp")


if __name__ == "__main__":
    unittest.main()
