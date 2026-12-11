import { Lang } from '../types/print';

export interface CopyDict {
  brand: string;
  navPassport: string;
  navIdCard: string;
  navDocument: string;
  navCalibration: string;
  nextCustomer: string;
  langToggle: string;
  homeHeading: string;
  homeSubheading: string;
  privacyLine: string;
  shortcutsLine: string;
  openCalibration: string;
  modePassportTitle: string;
  modePassportDesc: string;
  modePassportMeta: string;
  modeIdTitle: string;
  modeIdDesc: string;
  modeIdMeta: string;
  modeDocTitle: string;
  modeDocDesc: string;
  modeDocMeta: string;
  openMode: string;
  printBtn: string;
  downloadPdfBtn: string;
  downloadPngBtn: string;
  dropOrPaste: string;
  dropHint: string;
  uploadFile: string;
  uploadPhotoBtn: string;
  uploadPdfBtn: string;
  useWebcam: string;
  trySample: string;
  capturePhoto: string;
  cancel: string;
  // Color Correction & Background
  colorCorrection: string;
  presetNatural: string;
  presetStudio: string;
  presetWarm: string;
  presetCrispDoc: string;
  presetBwScan: string;
  saturation: string;
  sharpness: string;
  whitenBg: string;
  bgRemovalTitle: string;
  bgOriginal: string;
  bgWhite: string;
  bgBlue: string;
  bgLightBlue: string;
  bgRed: string;
  bgTransparent: string;
  bgCustom: string;
  bgSensitivity: string;
  bgFeather: string;
  // Passport
  photoSize: string;
  size35x45: string;
  size2x2: string;
  sizeStamp: string;
  sizeCustom: string;
  widthMm: string;
  heightMm: string;
  background: string;
  autoEnhance: string;
  brightness: string;
  contrast: string;
  skinTone: string;
  paperLayout: string;
  paper4x6: string;
  paperA4: string;
  copies: string;
  cutGuides: string;
  nameDateStrip: string;
  customerName: string;
  dateLabel: string;
  todayBtn: string;
  fineTuneCrop: string;
  zoom: string;
  horizontalPos: string;
  verticalPos: string;
  tiltStraighten: string;
  flipHorizontal: string;
  photoBorder: string;
  borderNone: string;
  borderGrey: string;
  borderBlack: string;
  resetCrop: string;
  faceDetected: string;
  faceFallback: string;
  detectingFace: string;
  pdfPageSelect: string;
  // ID Card
  cardPreset: string;
  presetAadhaar: string;
  presetPan: string;
  presetVoter: string;
  presetDl: string;
  presetAyushman: string;
  presetCustom: string;
  frontSide: string;
  backSide: string;
  uploadPdf: string;
  pdfPasswordTitle: string;
  pdfPasswordHint: string;
  pdfPasswordPlaceholder: string;
  unlockPdf: string;
  wrongPassword: string;
  adjustCorners: string;
  autoDetectEdges: string;
  resetCorners: string;
  rotate90: string;
  applyCrop: string;
  layoutSideBySide: string;
  layoutStacked: string;
  colorMode: string;
  colorFull: string;
  colorBw: string;
  roundedCorners: string;
  cardBorder: string;
  maskAadhaar: string;
  maskPosition: string;
  sheetCustomers: string;
  addCustomerToSheet: string;
  customerSlot: string;
  removeCustomer: string;
  trySampleCard: string;
  // Documents
  addFiles: string;
  addSampleDoc: string;
  docPaper: string;
  paperLegal: string;
  paperLetter: string;
  orientation: string;
  portrait: string;
  landscape: string;
  pagesPerSheet: string;
  onePerSheet: string;
  twoPerSheet: string;
  scaleMode: string;
  scaleFit: string;
  scaleFill: string;
  scaleActual: string;
  scaleCustom: string;
  customScalePct: string;
  margins: string;
  marginNone: string;
  marginNarrow: string;
  marginStandard: string;
  headerTextLabel: string;
  headerTextPlaceholder: string;
  showPageNumbers: string;
  pagesInJob: string;
  moveUp: string;
  moveDown: string;
  duplicatePage: string;
  removePage: string;
  emptyDocTitle: string;
  emptyDocDesc: string;
  // Calibration
  calTitle: string;
  calDesc: string;
  calStep1: string;
  calStep2: string;
  calStep3: string;
  calMeasuredLabel: string;
  calScaleFactor: string;
  calReset: string;
  calPrintTest: string;
  calDownloadTest: string;
  // Common status
  sheetReady: string;
  dpiLabel: string;
  customerCleared: string;
  actualSizeNote: string;
  backHome: string;
}

const en: CopyDict = {
  brand: 'OneClick Print',
  navPassport: 'Passport Photo',
  navIdCard: 'ID Cards',
  navDocument: 'Documents',
  navCalibration: 'Calibration',
  nextCustomer: 'Next Customer',
  langToggle: 'हिन्दी',
  homeHeading: 'Upload, click once, print at exact size.',
  homeSubheading:
    'Built for fast photo shops and cyber cafes. Upload photos or PDFs in any mode, remove backgrounds, color-correct, and print at 300 DPI.',
  privacyLine: '100% in-browser processing · Zero file uploads · No customer photos or PDF passwords saved',
  shortcutsLine: 'Ctrl+V Paste · Ctrl+P Print · Esc Next Customer',
  openCalibration: '100 mm Printer Calibration',
  modePassportTitle: 'Passport Photo',
  modePassportDesc:
    'Upload photo or PDF, auto face crop, remove/replace background with edge tuning, color correction, and instant 4×6 or A4 sheets.',
  modePassportMeta: '35×45 mm · Photo & PDF · BG removal · Color correction',
  modeIdTitle: 'ID Cards',
  modeIdDesc:
    'Aadhaar, PAN, Voter ID, DL, and Ayushman at true 85.6×54 mm size. Upload photos or password PDFs, fix corners, whiten & color-correct.',
  modeIdMeta: '85.6×54 mm · Photo & PDF · Edge fix · Color & BG clean',
  modeDocTitle: 'Documents',
  modeDocDesc:
    'Upload photos and PDFs, remove grey scan shadows, color-correct, customize A4/Legal/2-up/headers, and merge into one print job.',
  modeDocMeta: 'A4 / Legal / Custom · Photo & PDF · 2-Up · Scan cleanup',
  openMode: 'Open Studio',
  printBtn: 'Print Now',
  downloadPdfBtn: 'Download PDF',
  downloadPngBtn: 'Cutout PNG',
  dropOrPaste: 'Drop photo or PDF here, or press Ctrl+V',
  dropHint: 'JPG, PNG, WEBP, PDF — processed locally in your browser',
  uploadFile: 'Upload Photo / PDF',
  uploadPhotoBtn: 'Upload Photo',
  uploadPdfBtn: 'Upload PDF',
  useWebcam: 'Webcam',
  trySample: 'Try Sample Photo',
  capturePhoto: 'Capture Photo',
  cancel: 'Cancel',
  colorCorrection: 'Color Correction & Cleanup',
  presetNatural: 'Original',
  presetStudio: 'Studio Crisp',
  presetWarm: 'Warm Skin',
  presetCrispDoc: 'Clean Scan',
  presetBwScan: 'B&W Crisp',
  saturation: 'Saturation',
  sharpness: 'Sharpness',
  whitenBg: 'Remove Grey Paper / Whiten BG',
  bgRemovalTitle: 'Background Removal & Colour',
  bgOriginal: 'Keep BG',
  bgWhite: 'White',
  bgBlue: 'Blue',
  bgLightBlue: 'Sky',
  bgRed: 'Red',
  bgTransparent: 'No BG',
  bgCustom: 'Custom',
  bgSensitivity: 'Cutout Tolerance',
  bgFeather: 'Edge Smoothness',
  photoSize: 'Photo Size',
  size35x45: '35×45 mm',
  size2x2: '2×2 inch',
  sizeStamp: 'Stamp (20×25)',
  sizeCustom: 'Custom',
  widthMm: 'Width (mm)',
  heightMm: 'Height (mm)',
  background: 'Background Removal',
  autoEnhance: 'Auto Color Balance',
  brightness: 'Brightness',
  contrast: 'Contrast',
  skinTone: 'Warmth / Tone',
  paperLayout: 'Paper & Layout',
  paper4x6: '4×6 inch (8 photos)',
  paperA4: 'A4 Sheet (up to 30)',
  copies: 'Number of Copies',
  cutGuides: 'Thin cutting guides',
  nameDateStrip: 'Name & Date strip below photo',
  customerName: 'Name on photo',
  dateLabel: 'Date',
  todayBtn: 'Today',
  fineTuneCrop: 'Customize Framing & Rotate',
  zoom: 'Zoom',
  horizontalPos: 'Left / Right',
  verticalPos: 'Head Height',
  tiltStraighten: 'Straighten Tilt',
  flipHorizontal: 'Flip Mirror',
  photoBorder: 'Photo Frame Border',
  borderNone: 'None',
  borderGrey: 'Thin Grey',
  borderBlack: 'Thin Black',
  resetCrop: 'Reset',
  faceDetected: 'Face centred automatically',
  faceFallback: 'Portrait framed automatically',
  detectingFace: 'Detecting face & background...',
  pdfPageSelect: 'PDF Page',
  cardPreset: 'Card Type',
  presetAadhaar: 'Aadhaar',
  presetPan: 'PAN Card',
  presetVoter: 'Voter ID',
  presetDl: 'Driving Licence',
  presetAyushman: 'Ayushman',
  presetCustom: 'Custom',
  frontSide: 'Front Side',
  backSide: 'Back Side',
  uploadPdf: 'Upload e-Aadhaar / ID PDF',
  pdfPasswordTitle: 'PDF Password Required',
  pdfPasswordHint:
    'For e-Aadhaar, enter first 4 letters of name in CAPITALS + birth year (e.g. RAVI1995). Never saved.',
  pdfPasswordPlaceholder: 'Enter PDF password',
  unlockPdf: 'Unlock & Load',
  wrongPassword: 'Incorrect password. Please try again.',
  adjustCorners: 'Fix Corners',
  autoDetectEdges: 'Auto-Detect Edges',
  resetCorners: 'Reset Full',
  rotate90: 'Rotate 90°',
  applyCrop: 'Apply Crop',
  layoutSideBySide: 'Side by Side',
  layoutStacked: 'Stacked',
  colorMode: 'Print Colour',
  colorFull: 'Colour',
  colorBw: 'Black & White',
  roundedCorners: 'PVC Rounded Corners',
  cardBorder: 'Thin Card Border',
  maskAadhaar: 'Mask first 8 Aadhaar digits (XXXX XXXX)',
  maskPosition: 'Mask vertical position',
  sheetCustomers: 'Customers on this A4 Sheet',
  addCustomerToSheet: 'Add Another Customer to Sheet',
  customerSlot: 'Customer',
  removeCustomer: 'Remove',
  trySampleCard: 'Try Sample Tilted Card',
  addFiles: 'Add Photos or PDFs',
  addSampleDoc: 'Add Sample Page',
  docPaper: 'Paper Size',
  paperLegal: 'Legal',
  paperLetter: 'Letter',
  orientation: 'Orientation',
  portrait: 'Portrait',
  landscape: 'Landscape',
  pagesPerSheet: 'Pages per Sheet',
  onePerSheet: '1 Page',
  twoPerSheet: '2-Up',
  scaleMode: 'Scaling',
  scaleFit: 'Fit',
  scaleFill: 'Fill',
  scaleActual: 'Actual',
  scaleCustom: 'Custom %',
  customScalePct: 'Custom Scale',
  margins: 'Margins',
  marginNone: 'None (0 mm)',
  marginNarrow: 'Narrow (5 mm)',
  marginStandard: 'Standard (10 mm)',
  headerTextLabel: 'Optional Top Header Text',
  headerTextPlaceholder: 'e.g. Verified Copy — CSC Counter',
  showPageNumbers: 'Print page numbers at bottom',
  pagesInJob: 'Pages in Print Job',
  moveUp: 'Move Up',
  moveDown: 'Move Down',
  duplicatePage: 'Duplicate',
  removePage: 'Remove',
  emptyDocTitle: 'Upload photos or PDF files to customize & print',
  emptyDocDesc:
    'Drop multiple photos or PDFs, or paste with Ctrl+V. Clean shadows, adjust colors, reorder pages, and print on A4, Legal, or Custom size.',
  calTitle: 'Printer Scale Calibration',
  calDesc: 'Verify that your printer outputs true physical millimetres with zero unwanted scaling.',
  calStep1: '1. Print this A4 calibration sheet with printer scaling set to 100% / Actual Size.',
  calStep2: '2. Measure the 100 mm horizontal bar using a physical scale ruler.',
  calStep3:
    '3. If it measures slightly off (e.g. 98.5 mm), enter the measured value below to auto-compensate all future prints.',
  calMeasuredLabel: 'Measured length of 100 mm bar (mm)',
  calScaleFactor: 'Active Scale Compensation',
  calReset: 'Reset to 100.0 mm',
  calPrintTest: 'Print Calibration Sheet',
  calDownloadTest: 'Download Calibration PDF',
  sheetReady: 'Print-ready sheet',
  dpiLabel: '300 DPI · Exact mm',
  customerCleared: 'Cleared for next customer',
  actualSizeNote: 'Set printer dialog Scale to 100% / Actual Size and Margins to None.',
  backHome: 'All Modes',
};

const hi: CopyDict = {
  brand: 'OneClick Print',
  navPassport: 'पासपोर्ट फोटो',
  navIdCard: 'आईडी कार्ड',
  navDocument: 'दस्तावेज़',
  navCalibration: 'कैलिब्रेशन',
  nextCustomer: 'अगला ग्राहक',
  langToggle: 'English',
  homeHeading: 'फ़ाइल अपलोड करें, एक क्लिक करें, सही साइज में प्रिंट पाएं।',
  homeSubheading:
    'साइबर कैफे और फोटो शॉप के लिए। हर सेक्शन में फोटो या PDF अपलोड करें, बैकग्राउंड हटाएं, कलर सुधारें और 300 DPI में प्रिंट करें।',
  privacyLine: '100% ब्राउज़र में प्रोसेसिंग · कोई सर्वर अपलोड नहीं · ग्राहक की फोटो या PDF पासवर्ड सेव नहीं होता',
  shortcutsLine: 'Ctrl+V पेस्ट · Ctrl+P प्रिंट · Esc अगला ग्राहक',
  openCalibration: '100 mm प्रिंटर कैलिब्रेशन',
  modePassportTitle: 'पासपोर्ट फोटो',
  modePassportDesc:
    'फोटो या PDF अपलोड करें, चेहरा ऑटो क्रॉप, बैकग्राउंड हटाएं/बदलें, कलर करेक्शन और 4×6 या A4 शीट तुरंत पाएं।',
  modePassportMeta: '35×45 mm · फोटो और PDF · बैकग्राउंड रिमूव · कलर करेक्शन',
  modeIdTitle: 'आईडी कार्ड',
  modeIdDesc:
    'आधार, पैन, वोटर आईडी, DL और आयुष्मान असली 85.6×54 mm में। फोटो या पासवर्ड PDF अपलोड करें, कोने और रंग सुधारें।',
  modeIdMeta: '85.6×54 mm · फोटो और PDF · किनारा सुधार · कलर और बैकग्राउंड साफ',
  modeDocTitle: 'दस्तावेज़ प्रिंट',
  modeDocDesc:
    'फोटो और PDF अपलोड करें, ग्रे शैडो हटाएं, कलर सुधारें, A4/Legal/2-Up और हेडर कस्टमाइज करके एक साथ प्रिंट करें।',
  modeDocMeta: 'A4 / Legal / कस्टम · फोटो और PDF · 2-Up · स्कैन क्लीनअप',
  openMode: 'खोलें',
  printBtn: 'प्रिंट करें',
  downloadPdfBtn: 'PDF डाउनलोड करें',
  downloadPngBtn: 'कटआउट PNG',
  dropOrPaste: 'फोटो या PDF यहाँ छोड़ें, या Ctrl+V से पेस्ट करें',
  dropHint: 'JPG, PNG, WEBP, PDF — सीधे आपके ब्राउज़र में प्रोसेस होता है',
  uploadFile: 'फोटो / PDF चुनें',
  uploadPhotoBtn: 'फोटो अपलोड',
  uploadPdfBtn: 'PDF अपलोड',
  useWebcam: 'वेबकैम',
  trySample: 'सैंपल फोटो आज़माएं',
  capturePhoto: 'फोटो खींचें',
  cancel: 'रद्द करें',
  colorCorrection: 'कलर करेक्शन और क्लीनअप',
  presetNatural: 'असली',
  presetStudio: 'स्टूडियो शार्प',
  presetWarm: 'वार्म स्किन',
  presetCrispDoc: 'क्लीन स्कैन',
  presetBwScan: 'B&W क्रिस्प',
  saturation: 'रंग गहराई (Saturation)',
  sharpness: 'शार्पनेस (Sharpness)',
  whitenBg: 'ग्रे बैकग्राउंड हटाएं / पेपर सफेद करें',
  bgRemovalTitle: 'बैकग्राउंड हटाना और रंग',
  bgOriginal: 'असली BG',
  bgWhite: 'सफेद',
  bgBlue: 'नीला',
  bgLightBlue: 'हल्का नीला',
  bgRed: 'लाल',
  bgTransparent: 'बिना BG',
  bgCustom: 'कस्टम',
  bgSensitivity: 'बैकग्राउंड कटआउट रेंज',
  bgFeather: 'किनारे की स्मूदनेस',
  photoSize: 'फोटो साइज',
  size35x45: '35×45 mm',
  size2x2: '2×2 इंच',
  sizeStamp: 'स्टाम्प (20×25)',
  sizeCustom: 'कस्टम',
  widthMm: 'चौड़ाई (mm)',
  heightMm: 'ऊँचाई (mm)',
  background: 'बैकग्राउंड हटाएं',
  autoEnhance: 'ऑटो कलर बैलेंस',
  brightness: 'चमक (Brightness)',
  contrast: 'कंट्रास्ट (Contrast)',
  skinTone: 'वार्म / स्किन टोन',
  paperLayout: 'पेपर और लेआउट',
  paper4x6: '4×6 इंच (8 फोटो)',
  paperA4: 'A4 शीट (30 तक)',
  copies: 'फोटो की संख्या',
  cutGuides: 'पतली कटिंग लाइन',
  nameDateStrip: 'फोटो के नीचे नाम और तारीख',
  customerName: 'ग्राहक का नाम',
  dateLabel: 'तारीख',
  todayBtn: 'आज',
  fineTuneCrop: 'क्रॉप, रोटेट और कस्टमाइज',
  zoom: 'ज़ूम',
  horizontalPos: 'बाएँ / दाएँ',
  verticalPos: 'सिर की स्थिति',
  tiltStraighten: 'सीधा करें (Tilt)',
  flipHorizontal: 'मिरर फ्लिप',
  photoBorder: 'फोटो बॉर्डर',
  borderNone: 'कोई नहीं',
  borderGrey: 'पतला ग्रे',
  borderBlack: 'पतला काला',
  resetCrop: 'रीसेट',
  faceDetected: 'चेहरा अपने-आप सेंटर हो गया',
  faceFallback: 'पोर्ट्रेट अपने-आप फ्रेम हो गया',
  detectingFace: 'चेहरा और बैकग्राउंड जांचा जा रहा है...',
  pdfPageSelect: 'PDF पेज',
  cardPreset: 'कार्ड का प्रकार',
  presetAadhaar: 'आधार कार्ड',
  presetPan: 'पैन कार्ड',
  presetVoter: 'वोटर आईडी',
  presetDl: 'ड्राइविंग लाइसेंस',
  presetAyushman: 'आयुष्मान कार्ड',
  presetCustom: 'कस्टम',
  frontSide: 'आगे का हिस्सा (Front)',
  backSide: 'पीछे का हिस्सा (Back)',
  uploadPdf: 'e-Aadhaar / ID PDF अपलोड करें',
  pdfPasswordTitle: 'PDF पासवर्ड दर्ज करें',
  pdfPasswordHint:
    'e-Aadhaar के लिए नाम के पहले 4 बड़े अक्षर + जन्म वर्ष डालें (जैसे RAVI1995)। पासवर्ड सेव नहीं होता।',
  pdfPasswordPlaceholder: 'PDF पासवर्ड लिखें',
  unlockPdf: 'अनलॉक और लोड करें',
  wrongPassword: 'गलत पासवर्ड। कृपया फिर से प्रयास करें।',
  adjustCorners: 'कोने ठीक करें',
  autoDetectEdges: 'किनारे ऑटो-डिटेक्ट करें',
  resetCorners: 'पूरा रीसेट',
  rotate90: '90° घुमाएं',
  applyCrop: 'क्रॉप लागू करें',
  layoutSideBySide: 'अगल-बगल',
  layoutStacked: 'ऊपर-नीचे',
  colorMode: 'प्रिंट रंग',
  colorFull: 'रंगीन (Colour)',
  colorBw: 'ब्लैक एंड व्हाइट',
  roundedCorners: 'PVC गोल कोने',
  cardBorder: 'पतला कार्ड बॉर्डर',
  maskAadhaar: 'आधार के पहले 8 अंक छुपाएं (XXXX XXXX)',
  maskPosition: 'मास्क की ऊँचाई',
  sheetCustomers: 'इस A4 शीट पर ग्राहक',
  addCustomerToSheet: 'एक और ग्राहक जोड़ें',
  customerSlot: 'ग्राहक',
  removeCustomer: 'हटाएं',
  trySampleCard: 'सैंपल तिरछा कार्ड आज़माएं',
  addFiles: 'फोटो या PDF जोड़ें',
  addSampleDoc: 'सैंपल पेज जोड़ें',
  docPaper: 'पेपर साइज',
  paperLegal: 'Legal',
  paperLetter: 'Letter',
  orientation: 'पेज दिशा',
  portrait: 'खड़ा (Portrait)',
  landscape: 'आड़ा (Landscape)',
  pagesPerSheet: 'एक शीट पर पेज',
  onePerSheet: '1 पेज',
  twoPerSheet: '2-Up',
  scaleMode: 'स्केलिंग',
  scaleFit: 'फिट',
  scaleFill: 'फिल',
  scaleActual: 'असली',
  scaleCustom: 'कस्टम %',
  customScalePct: 'कस्टम स्केल',
  margins: 'मार्जिन',
  marginNone: 'कोई नहीं (0 mm)',
  marginNarrow: 'कम (5 mm)',
  marginStandard: 'सामान्य (10 mm)',
  headerTextLabel: 'ऊपर का हेडर टेक्स्ट (वैकल्पिक)',
  headerTextPlaceholder: 'जैसे Verified Copy — CSC Counter',
  showPageNumbers: 'नीचे पेज नंबर प्रिंट करें',
  pagesInJob: 'प्रिंट जॉब में पेज',
  moveUp: 'ऊपर ले जाएं',
  moveDown: 'नीचे ले जाएं',
  duplicatePage: 'कॉपी बनाएं',
  removePage: 'हटाएं',
  emptyDocTitle: 'कस्टमाइज और प्रिंट करने के लिए फोटो या PDF जोड़ें',
  emptyDocDesc:
    'कई फोटो या PDF छोड़ें, या Ctrl+V से पेस्ट करें। बैकग्राउंड साफ करें, रंग सुधारें और A4, Legal या कस्टम साइज में प्रिंट करें।',
  calTitle: 'प्रिंटर स्केल कैलिब्रेशन',
  calDesc: 'जांचें कि आपका प्रिंटर बिना स्केलिंग के सटीक मिलीमीटर में प्रिंट कर रहा है।',
  calStep1: '1. प्रिंटर सेटिंग्स में Scale को 100% / Actual Size रखकर यह A4 शीट प्रिंट करें।',
  calStep2: '2. स्केल (रूलर) से 100 mm की सीधी लाइन को नापें।',
  calStep3:
    '3. अगर लंबाई थोड़ी कम या ज्यादा आए (जैसे 98.5 mm), तो नीचे भरें — आगे के सभी प्रिंट अपने-आप सही साइज में आएंगे।',
  calMeasuredLabel: '100 mm बार की नापी गई लंबाई (mm)',
  calScaleFactor: 'सक्रिय स्केल सुधार',
  calReset: '100.0 mm पर रीसेट करें',
  calPrintTest: 'कैलिब्रेशन शीट प्रिंट करें',
  calDownloadTest: 'कैलिब्रेशन PDF डाउनलोड करें',
  sheetReady: 'प्रिंट के लिए तैयार शीट',
  dpiLabel: '300 DPI · सटीक mm',
  customerCleared: 'अगले ग्राहक के लिए डेटा साफ कर दिया गया',
  actualSizeNote: 'प्रिंट डायलॉग में Scale: 100% / Actual Size और Margins: None चुनें।',
  backHome: 'सभी मोड',
};

export const translations: Record<Lang, CopyDict> = { en, hi };
