# ip2country-api

Small HTTP API that returns the 2-letter country code for an IP using an auto-updating MaxMind GeoLite2-Country database.

Created to be used with the [Traefik GeoBlock plugin](https://github.com/PascalMinder/geoblock) for when you don't want to use an external IP geolocation API. [Existing solutions exist](https://github.com/observabilitystack/geoip-api), but return complicated JSON responses that the GeoBlock plugin is not able to parse. This API only returns the 2 letter country code. It has no other features.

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
    environment:
      - MAXMIND_ACCOUNT_ID=${MAXMIND_ACCOUNT_ID:?Please set MAXMIND_ACCOUNT_ID in your environment}
      - MAXMIND_LICENSE_KEY=${MAXMIND_LICENSE_KEY:?Please set MAXMIND_LICENSE_KEY in your environment}
    restart: unless-stopped
```

## Setup with Traefik GeoBlock plugin

To have this container be used by the GeoBlock plugin, follow the instructions on [its GitHub](https://github.com/PascalMinder/geoblock?tab=readme-ov-file#configuration). Make sure that your Traefik container can reach the ip2country-api container. In the dynamic configuration of Traefik change the following keys to the adjusted values:

| Key                         | Value                          |
| --------------------------- | ------------------------------ |
| `api`                       | `"http://ip2country-api/{ip}"` |
| `unknownCountryApiResponse` | `"Not Found"`                  |

Below is an example configuration for only allowing requests made from local addresses and from Belgium, while denying all other requests. Adjust as needed.

```yaml
http:
  middlewares:
    geoblock-allow-be:
      plugin:
        geoblock:
          silentStartUp: false
          allowLocalRequests: true
          logLocalRequests: false
          logAllowedRequests: false
          logApiRequests: true
          api: "http://ip2country-api/{ip}"
          apiTimeoutMs: 1000
          cacheSize: 15
          forceMonthlyUpdate: true
          allowUnknownCountries: false
          unknownCountryApiResponse: "Not found"
          blackListMode: false
          countries:
            - BE
```
