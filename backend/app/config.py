import os


class Settings:
    database_url: str = os.getenv(
        "DATABASE_URL", "postgresql+psycopg://workflow:workflow@localhost:5432/workflow"
    )
    # Which implementation backs each connector: "mock" today; "odata" / "rest" once real ones exist.
    sap_connector_mode: str = os.getenv("SAP_CONNECTOR_MODE", "mock")
    zoho_connector_mode: str = os.getenv("ZOHO_CONNECTOR_MODE", "mock")
    # How often the background scheduler checks for Delay nodes that are due.
    scheduler_interval_seconds: float = float(os.getenv("SCHEDULER_INTERVAL_SECONDS", "2"))
    enable_scheduler: bool = os.getenv("ENABLE_SCHEDULER", "1") == "1"


settings = Settings()
