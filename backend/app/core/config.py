from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    # Turso
    turso_database_url: str = "file:local.db"   # fallback: local SQLite for dev
    turso_auth_token: str = ""

    # Security
    api_key: str = "dev-insecure-key"           # override in production via env var

    # App
    app_env: str = "development"
    log_level: str = "INFO"


settings = Settings()
