# ip2country-api

Small HTTP API that returns the 2-letter country code for an IP using an auto-updating MaxMind GeoLite2-Country database.

Created to be used with the [Traefik GeoBlock plugin](https://github.com/PascalMinder/geoblock) for when you don't want to use an external IP geolocation API. [Existing solution](https://github.com/observabilitystack/geoip-api) return complicated JSON responses that the GeoBlock plugin is not able to parse. This API only returns the 2 letter country code.

## Running the container

Requires a (free) [Maxmind account](https://www.maxmind.com/en/home) to be able to download the database. 
Required environment variables are:

- `MAXMIND_ACCOUNT_ID` Your account ID. Can be found on your account page.
- `MAXMIND_LICENSE_KEY` Navigate to **Manage license keys** from your account page to create a new key.

### Example compose file

```yaml
services:
  ip2country-api:
    image: ghcr.io/heinheinhein/ip2country-api
    ports:
      - "3000:3000"
    environment:
      - MAXMIND_ACCOUNT_ID=${MAXMIND_ACCOUNT_ID:?Please set MAXMIND_ACCOUNT_ID in your environment}
      - MAXMIND_LICENSE_KEY=${MAXMIND_LICENSE_KEY:?Please set MAXMIND_LICENSE_KEY in your environment}
    restart: unless-stopped
    healthcheck:
      test: ["CMD-SHELL", "curl -f http://localhost:3000/ || exit 1"]
      interval: 1m
      timeout: 10s
      retries: 3
```
