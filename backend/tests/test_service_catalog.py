import hashlib
import json
import sys
import unittest
import xml.etree.ElementTree as ET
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

    def test_every_catalog_service_has_a_unique_local_photo_and_illustration_fallback(self):
        project_root = Path(__file__).resolve().parents[2]
        manifest_path = project_root / "shared" / "service-image-sources.json"
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        photos = {
            (item["category_slug"], item["service_name"]): item
            for item in manifest["images"]
        }
        services = [
            (category, service)
            for category in SERVICE_CATALOG["categories"]
            for service in category["services"]
        ]
        photo_urls = [service["image_url"] for _, service in services]
        animation_urls = [service["animation_url"] for _, service in services]
        self.assertEqual(manifest["provider"], "Pexels")
        self.assertEqual(manifest["license"], "Pexels License")
        self.assertEqual(len(photos), len(services))
        self.assertEqual(len(photo_urls), 78)
        self.assertEqual(len(set(photo_urls)), len(photo_urls))
        self.assertEqual(len({item["photo_id"] for item in manifest["images"]}), 78)
        self.assertEqual(len({item["source_image_url"] for item in manifest["images"]}), 78)
        self.assertEqual(len(set(animation_urls)), len(animation_urls))

        photo_hashes = set()
        animation_hashes = set()
        for category, service in services:
            photo = photos.get((category["slug"], service["name"]))
            self.assertIsNotNone(photo, service["name"])
            self.assertEqual(service["image_url"], photo["image_url"])
            self.assertEqual(service["image_alt"], photo["image_alt"])
            photo_path = project_root.joinpath(*photo["image_url"].lstrip("/").split("/"))
            self.assertTrue(photo_path.is_file(), photo["image_url"])
            photo_bytes = photo_path.read_bytes()
            self.assertEqual(photo_bytes[:4], b"RIFF", photo["image_url"])
            self.assertEqual(photo_bytes[8:12], b"WEBP", photo["image_url"])
            photo_hashes.add(hashlib.sha256(photo_bytes).hexdigest())

            animation_url = service["animation_url"]
            animation_path = project_root.joinpath(*animation_url.lstrip("/").split("/"))
            fallback_path = animation_path.with_name(animation_path.name.replace("-animated.svg", "-static.svg"))
            self.assertTrue(fallback_path.is_file(), str(fallback_path))
            self.assertTrue(animation_path.is_file(), animation_url)
            fallback_bytes = fallback_path.read_bytes()
            animation_bytes = animation_path.read_bytes()
            self.assertIn(b"<svg", fallback_bytes[:500], str(fallback_path))
            self.assertIn(b"@keyframes", animation_bytes, animation_url)
            self.assertIn(b"prefers-reduced-motion", animation_bytes, animation_url)
            ET.fromstring(fallback_bytes)
            ET.fromstring(animation_bytes)
            animation_hashes.add(hashlib.sha256(animation_bytes).hexdigest())
        self.assertEqual(len(photo_hashes), len(photo_urls))
        self.assertEqual(len(animation_hashes), len(animation_urls))

        category_fallbacks = [category["image"] for category in SERVICE_CATALOG["categories"]]
        self.assertEqual(len(category_fallbacks), 16)
        self.assertEqual(len(set(category_fallbacks)), len(category_fallbacks))
        for fallback_url in category_fallbacks:
            fallback_path = project_root.joinpath(*fallback_url.lstrip("/").split("/"))
            self.assertTrue(fallback_path.is_file(), fallback_url)
            ET.parse(fallback_path)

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
            "images": ["/uploads/service-photo.webp"],
        }
        cleaned, error = validate_service_payload(base)
        self.assertIsNone(error)
        self.assertEqual(cleaned["currency"], "INR")

        missing_photo, error = validate_service_payload(
            {key: value for key, value in base.items() if key != "images"}
        )
        self.assertIsNone(missing_photo)
        self.assertEqual(error, "Upload at least one photo for this service.")

        partial_update, error = validate_service_payload(
            {"short_description": "Updated service summary."},
            partial=True,
        )
        self.assertIsNone(error)
        self.assertNotIn("images", partial_update)

        with_uploaded_image, error = validate_service_payload(
            {**base, "images": ["/uploads/service-photo.webp"]}
        )
        self.assertIsNone(error)
        self.assertEqual(with_uploaded_image["image_url"], "/uploads/service-photo.webp")

        with_animation, error = validate_service_payload(
            {**base, "animation_url": "/uploads/service-animation.webp"}
        )
        self.assertIsNone(error)
        self.assertEqual(with_animation["animation_url"], "/uploads/service-animation.webp")

        rejected_animation, error = validate_service_payload(
            {**base, "animation_url": "https://example.com/animation.json"}
        )
        self.assertIsNone(rejected_animation)
        self.assertIsNotNone(error)

        rejected_traversal, error = validate_service_payload(
            {**base, "animation_url": "/src/assets/illustrations/services/../../unexpected.webp"}
        )
        self.assertIsNone(rejected_traversal)
        self.assertIsNotNone(error)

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
            {
                "_id": "service-1",
                **service,
                "images": ["/uploads/healthcare.webp"],
                "animation_url": "/uploads/healthcare-animation.webp",
            },
            {"_id": "merchant-1", **unverified_merchant},
        )
        self.assertEqual(public_service["merchant"]["professional_credentials"], [])
        self.assertEqual(public_service["image_url"], "/uploads/healthcare.webp")
        self.assertEqual(public_service["animation_url"], "/uploads/healthcare-animation.webp")


if __name__ == "__main__":
    unittest.main()
