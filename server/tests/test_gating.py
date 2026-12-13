import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from gating import apply_grant  # noqa: E402

NOW = 1_800_000_000


class GrantTiersTest(unittest.TestCase):
    def test_fixed_tiers_add_to_a_running_grant(self):
        self.assertEqual(apply_grant('15m', NOW, 0, 0), (NOW + 900, 0))
        self.assertEqual(apply_grant('30m', NOW, NOW + 600, 0), (NOW + 600 + 1800, 0))

    def test_midnight_ends_after_the_given_minutes(self):
        self.assertEqual(apply_grant('midnight', NOW, 0, 0, minutes=95), (NOW + 95 * 60, 0))

    def test_midnight_never_shortens_a_longer_grant(self):
        longer = NOW + 3 * 3600
        self.assertEqual(apply_grant('midnight', NOW, longer, 0, minutes=30), (longer, 0))

    def test_custom_minutes_add_to_a_running_grant(self):
        self.assertEqual(apply_grant('custom', NOW, NOW + 600, 0, minutes=25), (NOW + 600 + 25 * 60, 0))

    def test_custom_and_midnight_need_minutes_in_range(self):
        for tier in ('custom', 'midnight'):
            with self.subTest(tier=tier):
                with self.assertRaises(ValueError):
                    apply_grant(tier, NOW, 0, 0)
                with self.assertRaises(ValueError):
                    apply_grant(tier, NOW, 0, 0, minutes=0)
                with self.assertRaises(ValueError):
                    apply_grant(tier, NOW, 0, 0, minutes=24 * 60 + 1)

    def test_settings_and_end_keep_their_meaning(self):
        self.assertEqual(apply_grant('settings', NOW, 5, 0), (5, NOW + 900))
        self.assertEqual(apply_grant('end', NOW, NOW + 900, NOW + 900), (0, 0))


if __name__ == '__main__':
    unittest.main()
