import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".agents/skills/wow-forever/scripts"))
from auctionator_prices import load_price_db  # noqa: E402

# One-entry CBOR maps: {"x": 1} and {"y": 2}.
CHUNKED = (
    'AUCTIONATOR_PRICE_DATABASE = {\n'
    '["__dbversion"] = 8,\n'
    '["PvP Horde"] = {\n'
    '"\xa1\x61x\x01",\n'
    '"\xa1\x61y\x02",\n'
    '["serialized"] = true,\n'
    '},\n'
    '["Old Realm"] = "\xa1\x61z\x03",\n'
    '}\n'
)


class LoadPriceDbTest(unittest.TestCase):
    def test_chunked_and_single_string_realms(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp, "Auctionator.lua")
            path.write_bytes(CHUNKED.encode("latin-1"))
            realms = load_price_db(path)
        self.assertEqual(realms["PvP Horde"], {"x": 1, "y": 2})
        self.assertEqual(realms["Old Realm"], {"z": 3})


if __name__ == "__main__":
    unittest.main()
