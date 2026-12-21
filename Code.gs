/**
 * Google Apps Script backend for Auto24 Motors Used Car Portal.
 * Features:
 *  - GET  : Returns all active cars from the "Cars" sheet as JSON.
 *  - POST :
 *      1) type: "car"          -> Uploads base64 photo (if provided) to Google Drive,
 *                                 sets "Anyone with the link can view", and appends row to "Cars".
 *      2) type: "upload_image" -> Uploads base64 photo to Google Drive and returns public URL.
 *      3) type: "inquiry"      -> Appends test drive / callback lead to "Inquiries".
 *
 * Setup:
 *  1. Open your Google Sheet -> Extensions -> Apps Script.
 *  2. Paste this entire file into Code.gs and save.
 *  3. Select setupSheets() in toolbar and click Run once (authorizes Sheets + Google Drive).
 *  4. Click Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone.
 *  5. Paste the /exec URL into config/dealer.json -> "appsScriptUrl".
 */

var SPREADSHEET_ID = '1jmWz7PpL6homWxVt10wZHkpYS-wOMeRSsWYNPnXpiqo'; // Auto24 Cars (xarsha/cars)
var CARS_SHEET_NAME = 'Cars';
var INQUIRIES_SHEET_NAME = 'Inquiries';
var DRIVE_FOLDER_NAME = 'cars';
var DRIVE_FOLDER_ID = '1PUGTSx7p-cAoRJtwB_UFZnw6UfJ44Ici'; // Google Drive: xarsha/cars/

var CAR_HEADERS = [
  'id', 'title', 'variant', 'year', 'price', 'oldPrice', 'km',
  'fuel', 'transmission', 'bodyType', 'owner', 'rto', 'city',
  'badge', 'image', 'notes', 'status'
];

var INQUIRY_HEADERS = [
  'Timestamp', 'Type', 'Name', 'Phone', 'Car', 'PreferredDate', 'Note'
];

function getTargetSpreadsheet() {
  return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(SPREADSHEET_ID);
}

function setupSheets() {
  var ss = getTargetSpreadsheet();

  var carsSheet = ss.getSheetByName(CARS_SHEET_NAME) || ss.insertSheet(CARS_SHEET_NAME);
  if (carsSheet.getLastRow() === 0) {
    carsSheet.appendRow(CAR_HEADERS);
    carsSheet.getRange(1, 1, 1, CAR_HEADERS.length).setFontWeight('bold');
  }

  var inqSheet = ss.getSheetByName(INQUIRIES_SHEET_NAME) || ss.insertSheet(INQUIRIES_SHEET_NAME);
  if (inqSheet.getLastRow() === 0) {
    inqSheet.appendRow(INQUIRY_HEADERS);
    inqSheet.getRange(1, 1, 1, INQUIRY_HEADERS.length).setFontWeight('bold');
  }

  // Ensure Drive folder exists & Drive permission is authorized
  var folder = getOrCreateImageFolder();
  Logger.log('Ready! Drive Image Folder ID: ' + folder.getId());
}

function getOrCreateImageFolder() {
  if (DRIVE_FOLDER_ID) {
    var pinned = DriveApp.getFolderById(DRIVE_FOLDER_ID);
    try { pinned.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
    return pinned;
  }
  var folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(DRIVE_FOLDER_NAME);
  try {
    folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {}
  return folder;
}

function uploadBase64ImageToDrive(base64Data, mimeType, fileName) {
  if (!base64Data) return '';
  var cleanBase64 = String(base64Data).replace(/^data:[^;]+;base64,/, '');
  var bytes = Utilities.base64Decode(cleanBase64);
  var type = mimeType || 'image/jpeg';
  var ext = type.indexOf('png') !== -1 ? '.png' : type.indexOf('webp') !== -1 ? '.webp' : '.jpg';
  var safeName = (fileName || ('car_' + Date.now())).replace(/[^a-zA-Z0-9._-]/g, '_');
  if (safeName.indexOf('.') === -1) safeName += ext;

  var blob = Utilities.newBlob(bytes, type, safeName);
  var folder = getOrCreateImageFolder();
  var file = folder.createFile(blob);

  // Make image publicly viewable so every website visitor can see it
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1000';
}

function doGet(e) {
  try {
    var ss = getTargetSpreadsheet();
    var sheet = ss.getSheetByName(CARS_SHEET_NAME) || ss.getSheets()[0];
    var values = sheet.getDataRange().getValues();

    if (values.length < 2) {
      return jsonResponse({ status: 'ok', cars: [] });
    }

    var headers = values[0].map(function (h) {
      return String(h).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    });

    var cars = [];
    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      var obj = {};
      for (var j = 0; j < headers.length; j++) {
        obj[headers[j]] = row[j];
      }

      var title = String(obj.title || obj.carname || obj.car || obj.model || '').trim();
      if (!title) continue;

      var status = String(obj.status || 'available').trim().toLowerCase();
      if (status === 'hidden' || status === 'deleted') continue;

      cars.push({
        id: String(obj.id || ('car-' + i)),
        title: title,
        variant: String(obj.variant || '').trim(),
        year: Number(obj.year || obj.modelyear || 0),
        price: Number(String(obj.price || 0).replace(/[^0-9.]/g, '')) || 0,
        oldPrice: Number(String(obj.oldprice || 0).replace(/[^0-9.]/g, '')) || 0,
        km: Number(String(obj.km || obj.kmdriven || 0).replace(/[^0-9.]/g, '')) || 0,
        fuel: String(obj.fuel || obj.fueltype || 'Petrol').trim(),
        transmission: String(obj.transmission || 'Manual').trim(),
        bodyType: String(obj.bodytype || obj.body || 'SUV').trim(),
        owner: String(obj.owner || obj.ownership || '1st Owner').trim(),
        rto: String(obj.rto || obj.rtocode || '').trim().toUpperCase(),
        city: String(obj.city || obj.location || '').trim(),
        badge: String(obj.badge || (status === 'sold' ? 'Sold' : 'Verified')).trim(),
        image: normalizeImageUrl(String(obj.image || obj.photourl || obj.photo || '').trim()),
        notes: String(obj.notes || obj.highlights || obj.description || '').trim(),
        status: status
      });
    }

    return jsonResponse({ status: 'ok', cars: cars });
  } catch (err) {
    return jsonResponse({ status: 'error', message: err.toString(), cars: [] });
  }
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);
    var ss = getTargetSpreadsheet();

    // 1. Standalone image upload to Google Drive
    if (payload.type === 'upload_image') {
      var uploadedUrl = uploadBase64ImageToDrive(payload.imageBase64, payload.mimeType, payload.fileName);
      return jsonResponse({ status: 'ok', imageUrl: uploadedUrl });
    }

    // 2. Customer inquiry / test drive booking
    if (payload.type === 'inquiry') {
      var inqSheet = ss.getSheetByName(INQUIRIES_SHEET_NAME) || ss.insertSheet(INQUIRIES_SHEET_NAME);
      if (inqSheet.getLastRow() === 0) {
        inqSheet.appendRow(INQUIRY_HEADERS);
      }
      inqSheet.appendRow([
        new Date(),
        payload.inquiryType || 'Callback',
        payload.name || '',
        payload.phone || '',
        payload.car || 'General Inquiry',
        payload.date || '',
        payload.note || ''
      ]);
      return jsonResponse({ status: 'ok', saved: 'inquiry' });
    }

    // 3. New car listing (with automatic Drive photo upload if imageBase64 is provided)
    var carSheet = ss.getSheetByName(CARS_SHEET_NAME) || ss.insertSheet(CARS_SHEET_NAME);
    if (carSheet.getLastRow() === 0) {
      carSheet.appendRow(CAR_HEADERS);
    }

    var c = payload.car || payload;
    var finalImageUrl = normalizeImageUrl(c.image || '');
    if (c.imageBase64) {
      finalImageUrl = uploadBase64ImageToDrive(
        c.imageBase64,
        c.imageMimeType || 'image/jpeg',
        c.imageName || ((c.title || 'car') + '_' + Date.now() + '.jpg')
      );
    }

    carSheet.appendRow([
      c.id || ('car-' + Date.now()),
      c.title || '',
      c.variant || '',
      Number(c.year || 0),
      Number(c.price || 0),
      Number(c.oldPrice || 0),
      Number(c.km || 0),
      c.fuel || 'Petrol',
      c.transmission || 'Manual',
      c.bodyType || 'SUV',
      c.owner || '1st Owner',
      String(c.rto || '').toUpperCase(),
      c.city || '',
      c.badge || 'Verified',
      finalImageUrl,
      c.notes || '',
      c.status || 'available'
    ]);

    return jsonResponse({ status: 'ok', saved: 'car', imageUrl: finalImageUrl });
  } catch (err) {
    return jsonResponse({ status: 'error', message: err.toString() });
  }
}

function normalizeImageUrl(url) {
  if (!url) return '';
  var match = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return 'https://drive.google.com/thumbnail?id=' + match[1] + '&sz=w1000';
  }
  return url;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
