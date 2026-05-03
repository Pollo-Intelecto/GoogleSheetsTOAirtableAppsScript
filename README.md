# Google Sheets → Airtable Sync

A Google Apps Script automation that syncs lead data from a Google Spreadsheet into an Airtable base. It handles record creation, updates, duplicate detection by phone number, and linked record resolution for agents and clients.

---

## What It Does

The sync runs through the following function chain:

1. **`syncGoogleSheetToAirtable()`** — Main orchestrator. Reads all rows from the configured Google Sheet, applies field mappings, and decides whether to create or update each Airtable record.

2. **`buildAgentIdMap()`** — Called once at startup. Fetches all employee records from the Airtable Employees table and returns a lookup dictionary mapping each `Employee's ID` → its Airtable record ID. Used to resolve linked-record fields for agents.

3. **`buildClientNameMap()`** — Called once at startup. Same pattern as above but for the Clients table, mapping each `Campaign's Name` → its Airtable record ID.

4. **`findRecordIdByPhone()`** — Called per row when no stored Airtable record ID exists. Queries Airtable for a duplicate record by phone number before creating a new one (deduplication guard).

5. **`patchOptions()` / `postOptions()`** — Shared fetch helper functions that build the PATCH and POST request options for the Airtable API.

### Sync Logic Per Row

```
Has airtable_record_id in sheet?
  ├── YES → PATCH existing record directly
  └── NO  → Search Airtable by phone number
              ├── FOUND  → PATCH existing record, write ID back to sheet
              └── NOT FOUND → POST new record, write new ID back to sheet
```

---

## Project Structure

```
├── Code.gs               # Main sync logic
├── config.gs             # Your private config (gitignored — never committed)
├── config.example.gs     # Config template — copy this to get started
├── .gitignore
└── README.md
```

---

## Setup

### 1. Copy the config file

In your Google Apps Script project, create a new file called `config.gs` and copy the contents of `config.example.gs` into it. Then fill in your values:

```js
const CONFIG = {
  AIRTABLE_TOKEN:   'your_airtable_pat_here',
  BASE_ID:          'appXXXXXXXXXXXXXX',
  LEADS_TABLE_ID:   'tblXXXXXXXXXXXXXX',
  GRID_TABLE_ID:    'tblXXXXXXXXXXXXXX',
  CLIENTS_TABLE_ID: 'tblXXXXXXXXXXXXXX',
  SHEET_NAME:       'Your Sheet Tab Name Here',
  START_AT:         0,
};
```

| Field | Where to find it |
|---|---|
| `AIRTABLE_TOKEN` | [airtable.com/create/tokens](https://airtable.com/create/tokens) |
| `BASE_ID` | Your base URL: `airtable.com/appXXXX/...` |
| `LEADS_TABLE_ID` | URL when the Leads table is open |
| `GRID_TABLE_ID` | URL when the Employees table is open |
| `CLIENTS_TABLE_ID` | URL when the Clients table is open |
| `SHEET_NAME` | The tab name at the bottom of your Google Sheet |
| `START_AT` | Row index (0-based) to start from. Use `0` to sync all rows. Increase to resume a partial sync. |

### 2. Add the `airtable_record_id` column

Make sure your Google Sheet has a column with the header exactly `airtable_record_id`. The script writes Airtable record IDs back into this column after creating or matching records. This is what prevents duplicates on subsequent runs.

### 3. Run the sync

In the Apps Script editor, select `syncGoogleSheetToAirtable` from the function dropdown and click **Run**. Grant the required permissions on the first run.

---

## Field Mapping

The script maps the following Google Sheet columns to Airtable fields:

| Google Sheet Column | Airtable Field |
|---|---|
| Agent's ID | Agent's ID *(linked record)* |
| Qualification | Status |
| Seller Name | Owner Name |
| Phone number | Lead Phone Number |
| Property Address / APN or Reference Number | Lead Address |
| Client's Name | Client's Name *(linked record)* |
| Lead Temperature | Lead Temperature |
| Campaign Name | LC Campaign |
| DQ Reason | LC Reason for Backfire |
| Callback Reason | LC Callback Reason |
| Disqualifier | LC Disqualifier |

To change or extend the mapping, edit the `fieldMapping` object in `Code.gs`.

---

## Notes

- The script sleeps 250ms between rows to stay within Airtable's API rate limits.
- Rows where the Agent's ID or Client's Name cannot be resolved to a linked record are skipped and logged.
- Phone numbers are stripped to digits only. Rows with no digits default to `"0000"`.
- `config.gs` is excluded from version control via `.gitignore` and should never be committed.
