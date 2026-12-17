# Changelog

## 0.2.0

- History: new **History → Get Many** reads the lookups made on your account, newest first, free. Filter by date, kind of lookup, where it came from (API, dashboard, extension, bulk or MCP) and the people on your team by phone number. **Return All** follows the pages for you.
- Bulk Job: new **Start LinkedIn Batch** looks up up to 100 LinkedIn profiles sent as a list, with no file. It returns a `job_id`; read it with **Get**. A longer list still goes through **Start LinkedIn Enrichment** with a file.
- Person: work email, personal email and phone lookups now also return a `person` field with what we hold about the person (name, role, location, skills and company), at no charge. Every field is always there and is blank when we have nothing. Batch rows carry it too.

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
