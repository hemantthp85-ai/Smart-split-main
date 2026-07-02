

export const generateUPILink = (upiId, name, amount) => {
  
  if (!upiId || !name || !amount) return null;
  
  const cleanUPI = upiId.toLowerCase().trim();
  if (!/^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$/.test(cleanUPI)) {
    return null;
  }
  
  const rawAmount = parseFloat(
    String(amount).replace(/,/g, '')
  );
  const formattedAmount = Number.isInteger(rawAmount)
    ? String(rawAmount)
    : rawAmount.toFixed(2);

  const cleanName = name
    .trim()
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .slice(0, 50);

  const note = 'SplitSmart';

  const baseParams = 
    `pa=${encodeURIComponent(cleanUPI)}` +
    `&pn=${encodeURIComponent(cleanName)}` +
    `&am=${formattedAmount}` +
    `&tn=${encodeURIComponent(note)}` +
    `&cu=INR`;

  const upiScheme = `upi://pay?${baseParams}`;

  const intentUrl = 
    `intent://pay?${baseParams}` +
    `#Intent;` +
    `scheme=upi;` +
    `package=com.google.android.apps.nbu.paisa.user;` +
    `end`;

  const phonePeIntent =
    `intent://pay?${baseParams}` +
    `#Intent;` +
    `scheme=upi;` +
    `package=com.phonepe.app;` +
    `end`;

  const paytmIntent =
    `intent://pay?${baseParams}` +
    `#Intent;` +
    `scheme=upi;` +
    `package=net.one97.paytm;` +
    `end`;

  const phonePeDirectUrl = `phonepe://pay?${baseParams}`;
  const gPayDirectUrl = `tez://upi/pay?${baseParams}`;  // Google Pay direct scheme

  return {
    upiScheme,        // generic fallback
    gPay: intentUrl,
    gPayDirect: gPayDirectUrl,
    phonePe: phonePeIntent,
    phonePeDirect: phonePeDirectUrl,
    paytm: paytmIntent,
    params: baseParams,
  };
};

export const debugUPILink = (upiId, name, amount) => {
  const links = generateUPILink(upiId, name, amount);
  console.log('Generated UPI links:', links);
  return links;
};

export const buildUPILink = (upiId, name, amount) => {
  const res = generateUPILink(upiId, name, amount);
  return res ? res.upiScheme : null;
};

export const VALID_UPI_HANDLES = [
  '@sbi', '@sbin',
  '@hdfcbank', '@okhdfcbank',
  '@icici', '@okicici',
  '@axisbank', '@okaxis',
  '@ybl', '@axl', '@ibl',
  '@paytm', '@ptyes', '@pthdfc',
  '@ptsbi', '@ptaxis',
  '@oksbi', '@okaxis',
  '@okicici', '@okhdfcbank',
  '@kotak', '@kmbl',
  '@pnb',
  '@barodampay',
  '@cnrb',
  '@unionbank',
  '@idbi',
  '@fbl',
  '@indus',
  '@rbl',
  '@upi',
  '@apl',     // Amazon Pay
  '@rapl',    // Razorpay
  '@naviaxis',
  '@freecharge',
  '@ikwik',
  '@mobikwik',
  '@lime',
  '@airtel',
  '@airtelpaymentsbank',
];

export const UPI_HANDLE_CORRECTIONS = {
  '@oksbi': '@sbin',     // Most common mistake
  '@sbipay': '@sbin',
  '@sbibank': '@sbin',
  '@hdfcpay': '@hdfcbank',
  '@okhdfc': '@okhdfcbank',
  '@icicibank': '@icici',
  '@axispay': '@axisbank',
};

export const validateAndCorrectUPIId = (upiId) => {
  if (!upiId) return { valid: false, corrected: null };
  
  const clean = upiId.toLowerCase().trim();
  
  const formatOk = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$/.test(clean);
  if (!formatOk) return { valid: false, corrected: null };
  
  const handle = '@' + clean.split('@')[1];
  const prefix = clean.split('@')[0];
  
  if (UPI_HANDLE_CORRECTIONS[handle]) {
    const correctedHandle = UPI_HANDLE_CORRECTIONS[handle];
    return {
      valid: true, // mark as valid so users are not blocked from proceeding
      needsCorrection: true,
      corrected: prefix + correctedHandle,
      message: `"${handle}" is a proprietary Google Pay handle and may fail in other UPI apps. Did you mean "${correctedHandle}"?`,
    };
  }
  
  const isKnownHandle = VALID_UPI_HANDLES.includes(handle);
  
  return {
    valid: true, // allow even unknown handles
    isKnownHandle,
    warning: !isKnownHandle 
      ? `"${handle}" is uncommon. Please double-check.`
      : null,
    corrected: clean,
  };
};
