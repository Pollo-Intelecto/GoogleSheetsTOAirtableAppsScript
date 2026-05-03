// ─────────────────────────────────────────────────────────────
//  CONFIGURATION TEMPLATE
//  Copy this file, rename it to config.gs, and fill in your values.
//  config.gs is listed in .gitignore and will never be committed.
// ─────────────────────────────────────────────────────────────

const CONFIG = {

  // Airtable Personal Access Token
  // Generate one at: https://airtable.com/create/tokens
  AIRTABLE_TOKEN: 'your_airtable_pat_here',

  // Airtable Base ID  (starts with "app")
  // Found in your base URL: airtable.com/appXXXXXXXXXXXXXX/...
  BASE_ID: 'appXXXXXXXXXXXXXX',

  // Airtable Table IDs  (start with "tbl")
  // Found in the table URL when you open a specific table
  LEADS_TABLE_ID:   'tblXXXXXXXXXXXXXX',   // Leads / destination table
  GRID_TABLE_ID:    'tblXXXXXXXXXXXXXX',   // Employees table (agent ID lookup)
  CLIENTS_TABLE_ID: 'tblXXXXXXXXXXXXXX',   // Clients table (client name lookup)

  // Google Sheet name (the tab name at the bottom of your spreadsheet)
  SHEET_NAME: 'Your Sheet Tab Name Here',

  // Row index to start syncing from (0-based, so 0 = first data row after header).
  // Useful when resuming a partial sync. Set to 0 to sync everything.
  START_AT: 0,

};
