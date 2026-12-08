import pytest


@pytest.fixture(autouse=True)
def test_database(tmp_path, monkeypatch):
    """Point every test at its own empty database."""
    monkeypatch.setenv("UNDERCOVER_DB", str(tmp_path / "test.db"))
