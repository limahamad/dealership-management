import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).with_name('.env'))


def flag(name, default=False):
    return os.getenv(name, str(default)).lower() in ('true', '1', 'yes')


class Config:
    DB_HOST = os.getenv('DB_HOST', '127.0.0.1')
    DB_PORT = int(os.getenv('DB_PORT', '3306'))
    DB_NAME = os.getenv('DB_NAME', 'dealership')
    DB_USER = os.getenv('DB_USER', 'dealership_app')
    DB_PASSWORD = os.getenv('DB_PASSWORD', '')
    DB_POOL_SIZE = int(os.getenv('DB_POOL_SIZE', '5'))
    BUSINESS_TIMEZONE = os.getenv('BUSINESS_TIMEZONE', 'America/New_York')
    SLOT_CAPACITY = int(os.getenv('SLOT_CAPACITY', '0'))
    BOOKING_REQUIRES_OWNER = flag('BOOKING_REQUIRES_OWNER')
    ALLOW_HISTORICAL_BOOKINGS = flag('ALLOW_HISTORICAL_BOOKINGS')
    ALLOW_UNPLANNED_TASKS = flag('ALLOW_UNPLANNED_TASKS')
    API_KEY = os.getenv('API_KEY', '')
    MAX_CONTENT_LENGTH = 1024 * 1024
