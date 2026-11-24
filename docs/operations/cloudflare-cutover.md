# Moving DNS and the edge to Cloudflare

Today the three domains' DNS is at OVH and the server answers the web directly on ports 80 and 443. This procedure puts Cloudflare in front: DNS, TLS at the edge, a tunnel to the server (so its web ports can close), rate limiting on the public forms, and Cloudflare Access in front of the backoffice. Pulumi creates everything ([`packages/lpst-infra/src/edge.ts`](../../packages/lpst-infra/src/edge.ts)); the name-server change at the registrar is done by hand, and is the moment of cutover.

Each step can be stopped at, and every step before the name-server change has no effect on visitors.

## 0. What to have

- The Cloudflare account that already holds the R2 buckets, and an API token with the scopes listed in [`packages/lpst-infra/README.md`](../../packages/lpst-infra/README.md).
- An export of each zone from OVH (`lepetitsaintthomas.com`, `leclosdupetitsaintthomas.com`, `restaurant-petit-st-thomas.com`): every record, not only the web ones. **Mail depends on it**: MX, SPF, DKIM and DMARC records, and any verification TXT record.
- Access to the registrar (to change name servers and DNSSEC).

## 1. List the records that are not the sites'

In the stack's configuration, enable the edge and list every record from the OVH exports **except** the A/AAAA/CNAME records of the hosts the sites use (those become tunnel records, created automatically):

```yaml
lepetitsaintthomas:edge:
  enabled: true
  records:
    - {
        zone: restaurant,
        name: lepetitsaintthomas.com,
        type: MX,
        content: aspmx.l.google.com,
        priority: 1,
      }
    - {
        zone: restaurant,
        name: lepetitsaintthomas.com,
        type: TXT,
        content: 'v=spf1 include:_spf.google.com ~all',
      }
    - {
        zone: restaurant,
        name: google._domainkey.lepetitsaintthomas.com,
        type: TXT,
        content: 'v=DKIM1; k=rsa; p=…',
      }
    - {
        zone: housing,
        name: leclosdupetitsaintthomas.com,
        type: MX,
        content: …,
        priority: …,
      }
```

`zone` is `restaurant`, `housing` or `legacy`. These examples are placeholders: copy the real values from the exports. Compare the list with the export line by line; a record missing here stops existing at cutover.

## 2. Create the edge

```sh
bun nx run lpst-infra:preview   # read every line: only additions, nothing replaced
bun nx run lpst-infra:apply
pulumi stack output edge --show-secrets
```

This creates the three zones (not yet authoritative), their records, the tunnel and its routes, the TLS and security settings, the rate limit and Access. The output gives each zone's Cloudflare name servers and the tunnel's token.

At Cloudflare, check each zone's records against the OVH export once more. Cloudflare's dashboard also lists what it could not import.

## 3. Start the tunnel on the server

Put the token on the server and start the tunnel beside the running stack:

```sh
install -m 0600 -o deploy -g deploy /dev/stdin /opt/lpst/env/tunnel.env <<< 'TUNNEL_TOKEN=<token>'
cd /opt/lpst && docker compose --profile tunnel up --detach tunnel
docker compose logs tunnel   # "Registered tunnel connection" four times
```

The tunnel reaches Caddy on the server's loopback under each public host name, so Caddy's routes, redirects and certificates stay exactly as they are. Nothing uses the tunnel yet.

Test it before any DNS change, by sending a request for one host through Cloudflare's edge:

```sh
curl --resolve lepetitsaintthomas.com:443:<an IP of the zone's assigned Cloudflare name> https://lepetitsaintthomas.com/ -I
```

(Or add the host to `/etc/hosts` with a Cloudflare address from the zone's overview page, and browse the site.) Check each of the nine hosts in `src/edge.ts`, the backoffice's Access login, a menu PDF, and a reservation.

## 4. Cut over

1. At the registrar, **disable DNSSEC** for the domain and wait for the DS record's TTL to pass (a day is safe). A zone signed by OVH and served by Cloudflare does not resolve.
2. Change the domain's name servers to the two Cloudflare gave.
3. Repeat for the other two domains. Start with `restaurant-petit-st-thomas.com` (redirects only), then the housing site, then the restaurant.

Cloudflare emails when each zone is active. Visitors move over as their resolvers' caches expire; both paths serve the same server meanwhile.

## 5. After

- **DNSSEC**: at Cloudflare, each zone shows a DS record. Add it at the registrar.
- **Certificates**: Caddy keeps renewing its own. The tunnel routes `/.well-known/acme-challenge/` to Caddy's plain port for that. Check that a renewal works before closing the ports: watch Caddy's log (`journalctl -u caddy`) at the next renewal, which happens about a month before a certificate expires. If a renewal fails, keep port 80 open and investigate before step 6.
- **Monitoring** keeps checking the public addresses and needs no change.

## 6. Close the server's web ports

Once every zone is active and a certificate renewal has been seen to work through the tunnel:

```yaml
lepetitsaintthomas:edge:
  enabled: true
  closePublicWeb: true
```

`preview`, then `apply`: the Hetzner firewall keeps SSH only. Check the sites still answer, and that `curl https://<server IPv4>/` no longer connects.

## Going back

- Before step 4: stop the tunnel (`docker compose --profile tunnel stop tunnel`) and set `edge.enabled: false`. The zones and the tunnel are protected: Pulumi will refuse to delete them until they are unprotected by hand, which is deliberate.
- After step 4: reopen the ports (`closePublicWeb: false`, apply), then point the name servers back to OVH, whose zones are still there unless they were deleted. Do not delete them for a month.
