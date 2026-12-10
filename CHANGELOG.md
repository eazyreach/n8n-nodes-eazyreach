# Changelog

## 0.1.2

Documentation only. The node and credential now link to the EazyReach for n8n guide at docs.eazyreach.app/n8n. The README has two example workflows you can import, and no longer states search limits that depend on your plan.

## 0.1.1

Same node as 0.1.0, now published from GitHub Actions with an npm provenance attestation, so the package can be traced to this repository and commit. Checked against the live EazyReach API: sign-in, wallet balance and filter values.

## 0.1.0

First release.

- Sign in with the Client ID and Client Secret from the EazyReach dashboard; the node exchanges them for an access token and renews it by itself.
- Person: work emails, personal emails and phone numbers from a LinkedIn profile.
- Director: emails and phone numbers from a DIN.
- Company: directors (with their DINs) from a CIN.
- People Search: search with every filter the API has, and list the values the filters accept.
- Bulk Job: start a LinkedIn, DIN or CIN enrichment from a file or a file link, read a job (optionally wait for it to finish), pause, resume, cancel or re-run it, and estimate its cost.
- Account: read the wallet balance.
