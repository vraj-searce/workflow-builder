"""Sketch of a real Zoho implementation (not wired up).

Zoho uses OAuth 2.0 with long-lived refresh tokens. A real implementation would:

1. Exchange the refresh token at ``https://accounts.zoho.<dc>/oauth/v2/token`` for an access token,
   caching it until shortly before ``expires_in``.
2. Call the REST APIs with ``Authorization: Zoho-oauthtoken <token>`` and ``organization_id``:
   * lookup/create vendor   -> Zoho Books ``GET/POST /books/v3/contacts`` (contact_type=vendor)
   * sync_purchase_order    -> Zoho Books ``POST /books/v3/purchaseorders``
   * create_user            -> Zoho Directory / One ``POST /api/v1/users``
3. Translate Zoho's ``{"code": <non-zero>, "message": ...}`` responses into ``ConnectorError``.
"""

from app.connectors.zoho.base import ZohoConnector


class RestZohoConnector(ZohoConnector):
    implementation = "rest"

    def __init__(self, client_id: str, client_secret: str, refresh_token: str, organization_id: str,
                 data_center: str = "com"):
        self.client_id = client_id
        self.client_secret = client_secret
        self.refresh_token = refresh_token
        self.organization_id = organization_id
        self.accounts_url = f"https://accounts.zoho.{data_center}"
        self.api_url = f"https://www.zohoapis.{data_center}"
