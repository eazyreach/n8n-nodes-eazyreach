# n8n-nodes-eazyreach

An [n8n](https://n8n.io/) community node for [EazyReach](https://eazyreach.app). Find work emails, personal emails and phone numbers from a LinkedIn profile, search people, look up Indian company directors by DIN or CIN, and read your lookup history, from inside your workflows.

[Installation](#installation) ·
[Credentials](#credentials) ·
[Operations](#operations) ·
[Usage](#usage) ·
[Example workflows](#example-workflows) ·
[Compatibility](#compatibility) ·
[Resources](#resources) ·
[Version history](#version-history)

## Installation

Follow the [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) and enter the package name:

```
n8n-nodes-eazyreach
```

## Credentials

The node signs in with an EazyReach **Client ID** and **Client Secret**.

1. Sign in to your EazyReach dashboard and open **API & integrations**, then the **API keys** tab.
2. Create a key. Copy the **Client ID** and the **Client Secret**. The secret is shown once; create a new key if you lose it.
3. In n8n, create an **EazyReach API** credential and paste both values. Leave **API URL** as it is unless EazyReach support gave you another address.

You do not handle tokens. The node exchanges the ID and Secret for an access token itself and gets a new one when the old one runs out.

**API access has to be switched on for your EazyReach account.** If it is off, the credential test fails and calls answer "API access is not enabled for this account". Ask EazyReach support to turn it on. Search, bulk enrichment and CIN lookups each have their own switch too.

The credential test calls a free endpoint, so testing a credential costs nothing.

## Operations

| Resource | Operation | What it does |
|---|---|---|
| **Person (LinkedIn)** | Get Work Emails | Work emails from a LinkedIn profile URL, with a `person` field of what we hold about them |
| | Get Personal Emails | Personal emails from a LinkedIn profile URL, with the same `person` field |
| | Get Phone Numbers | Phone numbers from a LinkedIn profile URL, with the same `person` field |
| **Director (DIN)** | Get Emails | Emails linked to a director's DIN |
| | Get Phone Numbers | Phone numbers linked to a director's DIN |
| **Company (CIN)** | Get Directors | Company name, registered email and directors (with DINs) from a CIN |
| **People Search** | Search | Find people by title, seniority, company, industry, location and more |
| | Get Filter Values | The values the search filters accept (free) |
| **History** | Get Many | The lookups made on your account, newest first, filtered by date, kind, source or team member (free) |
| **Bulk Job** | Start LinkedIn / DIN / CIN Enrichment | Send a whole CSV or XLSX, as a file from an earlier node or as a link |
| | Start LinkedIn Batch | Send up to 100 LinkedIn links as a list, with no file |
| | Get | Read a job's progress and rows, optionally waiting until it ends |
| | Control | Pause, resume, cancel, retry failed rows or re-run a job |
| | Estimate Cost | The most a CIN or DIN file can cost before you send it (free) |
| **Account** | Get Wallet Balance | What is left in your EazyReach wallet (free) |

The node can also be used as a tool by an AI Agent.

## Usage

### What costs credits

- **Lookups** (emails, phones, directors) are charged only when something is found. Repeating a lookup you already made is free.
- **People Search** charges for each person returned, at your search rate. The **Limit** defaults to 50; keep it small while testing. Revealing a person's email or phone is a separate, later lookup.
- **Get Filter Values**, **Estimate Cost**, **Get Wallet Balance**, **History → Get Many** and the credential test are free.
- The **person** details that come with an email or phone lookup are never charged.

### Find a person's work email from a search

1. **People Search → Search** with a few filters (for example job title `CTO`, seniority `C-Suite`, location `Bengaluru`). Each result is one item, with its `linkedinUrl`.
2. **Person → Get Work Emails** with **LinkedIn URL** set to `{{ $json.linkedinUrl }}`.

### Reach a company's directors from its CIN

1. **Company → Get Directors** with the **CIN**, and **One Item per Director** switched on.
2. **Director → Get Emails** with **DIN** set to `{{ $json.din }}`. A DIN comes back with leading zeros (`00000001`); the node accepts it as it is.

### What comes back with an email or phone

Each Person lookup returns the contact and a `person` field: name, title, headline, location, skills, past roles and company (name, domain, industry, size, revenue and more). Every key is always there. When we hold nothing about the person, text is `""`, lists are `[]` and numbers are `null`, so `{{ $json.person.company.name }}` never fails. We do not have these details for everyone.

### Look up a list of profiles

1. **Bulk Job → Start LinkedIn Batch** with up to 100 links in **LinkedIn URLs**, one per line or separated by commas. To use the links of earlier items, set it to `{{ $input.all().map(item => item.json.linkedinUrl).join('\n') }}`. It returns a `job_id`.
2. **Bulk Job → Get** with that `job_id`, **Wait for Completion** on, and **One Item per Row** on. Each row has the emails and phones found, and its `person` field.

More than 100 links is refused before anything is sent. For a longer list, use **Start LinkedIn Enrichment** with a file.

### Read your lookup history

**History → Get Many** returns what was looked up, when, what came back and who ran it, newest first. Use **Filters** to narrow it by date, kind of lookup, where it came from, or the people on your team (by phone number with the country code). **Return All** follows the pages for you; it waits a moment between pages to stay inside the rate limit. Times without a zone are read as UTC. `credits` is in paise (100 paise is ₹1).

### Enrich a whole sheet

1. **Bulk Job → Start DIN Enrichment** (or LinkedIn, or CIN), with the CSV or XLSX as binary data or as a link. It returns a `job_id`.
2. **Bulk Job → Get** with that `job_id`, **Wait for Completion** on, and **One Item per Row** on. The rows come out as items.

Files must be `.csv` or `.xlsx` with a header row. EazyReach limits a CIN file to 2,000 rows and a DIN or LinkedIn file to 5,000. If your wallet runs out part way, the job pauses; recharge, then use **Control → Resume**.

### Good to know

- A CIN lookup can take 10 to 15 seconds the first time. The node waits up to two minutes.
- When EazyReach is busy or you hit a rate limit (`429`, `503`), turn on **Retry On Fail** in the node's settings.
- When your wallet is empty EazyReach answers "Zero Balance please recharge"; the node shows that with a note to recharge. Retrying will not help until you do.
- Search has a limit per minute, hour and day, and the numbers depend on your plan. See [rate limits](https://docs.eazyreach.app/rate-limits).
- Turn on **Continue On Fail** to get an item with the error message instead of stopping the workflow.

## Example workflows

Two workflows you can import and run. In n8n, open the workflow menu (⋯), choose **Import from URL**, paste the address, then pick your **EazyReach API** credential on each EazyReach step.

| Workflow | What it does | Import address |
|---|---|---|
| Find a work email from a LinkedIn profile | One LinkedIn address in, the work emails out. Replace the sample address with a real profile. | `https://raw.githubusercontent.com/eazyreach/n8n-nodes-eazyreach/main/examples/linkedin-to-work-email.json` |
| Search for people, then find their work emails | Finds five C-suite people by job title and country, then looks up each one's work email. | `https://raw.githubusercontent.com/eazyreach/n8n-nodes-eazyreach/main/examples/search-people-then-work-email.json` |

The first costs credits only when an email is found. The second is charged for each person the search returns, and for each email found, so keep its **Limit** small. The files are in the [examples](https://github.com/eazyreach/n8n-nodes-eazyreach/tree/main/examples) folder.

## Compatibility

Tested on n8n 2.50.9. Needs n8n community nodes enabled.

## Resources

- [EazyReach](https://eazyreach.app)
- [EazyReach for n8n: setup guide](https://docs.eazyreach.app/n8n)
- [EazyReach API documentation](https://docs.eazyreach.app)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)

## Version history

See [CHANGELOG.md](CHANGELOG.md).
