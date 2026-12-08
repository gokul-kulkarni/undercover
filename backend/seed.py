"""Rebuild the database: uv run -m backend.seed"""

from backend.db import db_path, init_db

if __name__ == "__main__":
    init_db(reset=True)
    print(f"Seeded {db_path()}")
