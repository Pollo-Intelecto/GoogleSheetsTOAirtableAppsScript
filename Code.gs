// ─────────────────────────────────────────────────────────────
//  Google Sheet → Airtable Sync
//  Requires config.gs to be present with a filled-in CONFIG object.
// ─────────────────────────────────────────────────────────────

function syncGoogleSheetToAirtable() {
  const { AIRTABLE_TOKEN, BASE_ID, LEADS_TABLE_ID, GRID_TABLE_ID, CLIENTS_TABLE_ID, SHEET_NAME, START_AT } = CONFIG;

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error(`Sheet "${SHEET_NAME}" not found. Check SHEET_NAME in config.gs.`);

  const data = sheet.getDataRange().getValues();
  const headers = data.shift().map(h => (h ? h.toString().trim() : ''));

  const airtableRecordIdCol = headers.indexOf('airtable_record_id');
  if (airtableRecordIdCol === -1) {
    throw new Error("No 'airtable_record_id' column found in sheet.");
  }

  Logger.log('Fetching records from Grid view...');
  const agentIdMap = buildAgentIdMap(AIRTABLE_TOKEN, BASE_ID, GRID_TABLE_ID);
  Logger.log(`Loaded ${Object.keys(agentIdMap).length} agent IDs from Employees`);

  Logger.log('Fetching records from Clients table...');
  const clientNameMap = buildClientNameMap(AIRTABLE_TOKEN, BASE_ID, CLIENTS_TABLE_ID);
  Logger.log(`Loaded ${Object.keys(clientNameMap).length} client names from Clients table`);

  const fieldMapping = {
    "Agent's ID":                                                    "Agent's ID",
    "Qualification":                                                 "Status",
    "Seller Name":                                                   "Owner Name",
    "Phone number":                                                  "Lead Phone Number",
    "Property Address/ APN or IF available Reference Number":        "Lead Address",
    "Client's Name":                                                 "Client's Name",
    "Lead Temperature":                                              "Lead Temperature",
    "Campaign Name":                                                 "LC Campaign",
    "DQ Reason":                                                     "LC Reason for Backfire",
    "Callback Reason":                                               "LC Callback Reason",
    "Disqualifier":                                                  "LC Disqualifier",
  };

  for (let i = START_AT; i < data.length; i++) {
    const row = data[i];
    const airtableRecordId = row[airtableRecordIdCol];
    const fields = {};
    let skipRow = false;

    for (const [sheetCol, airtableCol] of Object.entries(fieldMapping)) {
      const sheetIndex = headers.indexOf(sheetCol);
      if (sheetIndex === -1) continue;

      let value = row[sheetIndex];
      if (value !== null && value !== undefined) value = value.toString().trim();
      else value = '';

      // Clean phone number — digits only, fallback to "0000"
      if (sheetCol === "Phone number") {
        const digits = value.replace(/\D/g, '');
        value = digits.length ? digits : '0000';
      }

      // Resolve Agent's ID → linked Airtable record
      if (sheetCol === "Agent's ID") {
        const linkedRecordId = agentIdMap[String(value).trim()];
        if (linkedRecordId) {
          value = [linkedRecordId];
        } else {
          Logger.log(`No match found for Agent's ID: ${value} — skipping row ${i + 2}`);
          skipRow = true;
          break;
        }
      }

      // Resolve Client's Name → linked Airtable record
      if (sheetCol === "Client's Name") {
        const linkedRecordId = clientNameMap[String(value).trim()];
        if (linkedRecordId) {
          value = [linkedRecordId];
        } else {
          Logger.log(`No match found for Client's Name: ${value} — skipping row ${i + 2}`);
          skipRow = true;
          break;
        }
      }

      fields[airtableCol] = value;
    }

    if (skipRow || Object.keys(fields).length === 0) continue;

    try {
      if (airtableRecordId) {
        // Record ID already stored in the sheet — patch it directly
        const url = `https://api.airtable.com/v0/${BASE_ID}/${LEADS_TABLE_ID}/${airtableRecordId}`;
        UrlFetchApp.fetch(url, patchOptions(AIRTABLE_TOKEN, fields));
        Logger.log(`Updated record ${airtableRecordId} (row ${i + 2})`);

      } else {
        // No stored ID — check Airtable for a duplicate by phone before creating
        const phoneField = fields['Lead Phone Number'];
        const existingId = findRecordIdByPhone(AIRTABLE_TOKEN, BASE_ID, LEADS_TABLE_ID, phoneField);

        if (existingId) {
          const url = `https://api.airtable.com/v0/${BASE_ID}/${LEADS_TABLE_ID}/${existingId}`;
          UrlFetchApp.fetch(url, patchOptions(AIRTABLE_TOKEN, fields));
          sheet.getRange(i + 2, airtableRecordIdCol + 1).setValue(existingId);
          Logger.log(`Updated existing record (found by phone) ${existingId} (row ${i + 2})`);

        } else {
          const url = `https://api.airtable.com/v0/${BASE_ID}/${LEADS_TABLE_ID}`;
          const response = UrlFetchApp.fetch(url, postOptions(AIRTABLE_TOKEN, fields));
          const result = JSON.parse(response.getContentText());
          if (result.id) {
            sheet.getRange(i + 2, airtableRecordIdCol + 1).setValue(result.id);
            Logger.log(`Created new record ${result.id} (row ${i + 2})`);
          }
        }
      }

      Utilities.sleep(250); // Stay within Airtable rate limits

    } catch (e) {
      Logger.log(`Error syncing row ${i + 2}: ${e}`);
    }
  }

  Logger.log('Sync completed.');
}


// ─── Airtable fetch helpers ────────────────────────────────────

function patchOptions(token, fields) {
  return {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    payload: JSON.stringify({ fields }),
  };
}

function postOptions(token, fields) {
  return {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    payload: JSON.stringify({ fields }),
  };
}


// ─── Lookup helpers ────────────────────────────────────────────

/**
 * Searches Airtable for an existing lead by phone number.
 * Returns the record ID if found, or null.
 */
function findRecordIdByPhone(token, baseId, tableId, phone) {
  if (!phone) return null;
  const formula = `{Lead Phone Number}="${phone}"`;
  const url = `https://api.airtable.com/v0/${baseId}/${tableId}?filterByFormula=${encodeURIComponent(formula)}`;

  try {
    const response = UrlFetchApp.fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const result = JSON.parse(response.getContentText());
    if (result.records && result.records.length) return result.records[0].id;
  } catch (e) {
    Logger.log('Error searching for existing record by phone: ' + e);
  }
  return null;
}

/**
 * Builds a map of { employeeId → airtableRecordId } from the Employees table.
 */
function buildAgentIdMap(token, baseId, gridTableId) {
  const url = `https://api.airtable.com/v0/${baseId}/${gridTableId}?fields%5B%5D=Employee's%20ID`;
  let offset = null;
  const map = {};

  do {
    const response = UrlFetchApp.fetch(
      offset ? `${url}&offset=${offset}` : url,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const result = JSON.parse(response.getContentText());
    result.records.forEach(r => {
      const empId = r.fields["Employee's ID"];
      if (empId) map[String(empId).trim()] = r.id;
    });
    offset = result.offset;
  } while (offset);

  return map;
}

/**
 * Builds a map of { campaignName → airtableRecordId } from the Clients table.
 */
function buildClientNameMap(token, baseId, clientsTableId) {
  const url = `https://api.airtable.com/v0/${baseId}/${clientsTableId}?fields%5B%5D=Campaign's%20Name`;
  let offset = null;
  const map = {};

  do {
    const response = UrlFetchApp.fetch(
      offset ? `${url}&offset=${offset}` : url,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const result = JSON.parse(response.getContentText());
    result.records.forEach(r => {
      const clientName = r.fields["Campaign's Name"];
      if (clientName) map[String(clientName).trim()] = r.id;
    });
    offset = result.offset;
  } while (offset);

  return map;
}
