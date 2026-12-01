import React, { useEffect, useState } from "react";

export interface Country {
  code: string;       // e.g. "+91"
  dialCode: string;   // e.g. "91"
  country: string;    // e.g. "IN"
  name: string;       // e.g. "India"
  flag: string;       // e.g. "🇮🇳"
  digits: number;     // e.g. 10
}

export const COUNTRIES: Country[] = [
  { code: "+91", dialCode: "91", country: "IN", name: "India", flag: "🇮🇳", digits: 10 },
  { code: "+1", dialCode: "1", country: "US", name: "USA / Canada", flag: "🇺🇸", digits: 10 },
  { code: "+44", dialCode: "44", country: "GB", name: "UK", flag: "🇬🇧", digits: 10 },
  { code: "+971", dialCode: "971", country: "AE", name: "UAE", flag: "🇦🇪", digits: 9 },
  { code: "+966", dialCode: "966", country: "SA", name: "Saudi Arabia", flag: "🇸🇦", digits: 9 },
  { code: "+65", dialCode: "65", country: "SG", name: "Singapore", flag: "🇸🇬", digits: 8 },
  { code: "+61", dialCode: "61", country: "AU", name: "Australia", flag: "🇦🇺", digits: 9 },
  { code: "+965", dialCode: "965", country: "KW", name: "Kuwait", flag: "🇰🇼", digits: 8 },
  { code: "+974", dialCode: "974", country: "QA", name: "Qatar", flag: "🇶🇦", digits: 8 },
  { code: "+968", dialCode: "968", country: "OM", name: "Oman", flag: "🇴🇲", digits: 8 },
  { code: "+49", dialCode: "49", country: "DE", name: "Germany", flag: "🇩🇪", digits: 10 },
  { code: "+33", dialCode: "33", country: "FR", name: "France", flag: "🇫🇷", digits: 9 },
  { code: "+81", dialCode: "81", country: "JP", name: "Japan", flag: "🇯🇵", digits: 10 },
  { code: "+86", dialCode: "86", country: "CN", name: "China", flag: "🇨🇳", digits: 11 },
  { code: "+977", dialCode: "977", country: "NP", name: "Nepal", flag: "🇳🇵", digits: 10 },
  { code: "+880", dialCode: "880", country: "BD", name: "Bangladesh", flag: "🇧🇩", digits: 10 },
  { code: "+94", dialCode: "94", country: "LK", name: "Sri Lanka", flag: "🇱🇰", digits: 9 },
  { code: "+92", dialCode: "92", country: "PK", name: "Pakistan", flag: "🇵🇰", digits: 10 },
  { code: "+60", dialCode: "60", country: "MY", name: "Malaysia", flag: "🇲🇾", digits: 10 },
  { code: "+63", dialCode: "63", country: "PH", name: "Philippines", flag: "🇵🇭", digits: 10 },
  { code: "+234", dialCode: "234", country: "NG", name: "Nigeria", flag: "🇳🇬", digits: 10 },
  { code: "+27", dialCode: "27", country: "ZA", name: "South Africa", flag: "🇿🇦", digits: 9 },
  { code: "+55", dialCode: "55", country: "BR", name: "Brazil", flag: "🇧🇷", digits: 11 },
  { code: "+52", dialCode: "52", country: "MX", name: "Mexico", flag: "🇲🇽", digits: 10 },
  { code: "+64", dialCode: "64", country: "NZ", name: "New Zealand", flag: "🇳🇿", digits: 9 }
];

export const DEFAULT_COUNTRY: Country = COUNTRIES[0]!;

export function parsePhoneNumber(raw: string, fallbackCountryCode = "+91"): { country: Country; digits: string } {
  const fallback: Country = COUNTRIES.find((c) => c.code === fallbackCountryCode) || DEFAULT_COUNTRY;
  if (!raw || !raw.trim()) {
    return { country: fallback, digits: "" };
  }

  const str = raw.trim();

  // Explicit '+' prefix
  if (str.startsWith("+") || str.startsWith("00")) {
    const withoutPlus = str.startsWith("+") ? str.slice(1) : str.slice(2);
    const digitsOnly = withoutPlus.replace(/\D/g, "");
    
    // Sort countries by dialCode length descending to match +971 before +9 etc.
    const sorted = [...COUNTRIES].sort((a, b) => b.dialCode.length - a.dialCode.length);
    for (const c of sorted) {
      if (digitsOnly.startsWith(c.dialCode)) {
        const rem = digitsOnly.slice(c.dialCode.length).replace(/^0+/, "");
        return { country: c, digits: rem.slice(0, c.digits) };
      }
    }
  }

  // Without plus, check if it starts with dialCode
  const digitsOnly = str.replace(/\D/g, "");
  const sorted = [...COUNTRIES].sort((a, b) => b.dialCode.length - a.dialCode.length);
  for (const c of sorted) {
    if (digitsOnly.length > c.digits && digitsOnly.startsWith(c.dialCode)) {
      const rem = digitsOnly.slice(c.dialCode.length).replace(/^0+/, "");
      return { country: c, digits: rem.slice(0, c.digits) };
    }
  }

  // Trunk prefix 0
  if (digitsOnly.startsWith("0") && digitsOnly.length > fallback.digits) {
    return { country: fallback, digits: digitsOnly.slice(1, fallback.digits + 1) };
  }

  return { country: fallback, digits: digitsOnly.slice(0, fallback.digits) };
}

export function extractMobileDigitsOnly(raw: string, currentCountry: Country): { targetCountry: Country; digits: string } {
  if (!raw) return { targetCountry: currentCountry, digits: "" };
  const str = raw.trim();

  // Explicit '+' or '00'
  if (str.startsWith("+") || str.startsWith("00")) {
    const clean = (str.startsWith("+") ? str.slice(1) : str.slice(2)).replace(/\D/g, "");
    const sorted = [...COUNTRIES].sort((a, b) => b.dialCode.length - a.dialCode.length);
    for (const c of sorted) {
      if (clean.startsWith(c.dialCode)) {
        let rem = clean.slice(c.dialCode.length).replace(/^0+/, "");
        return { targetCountry: c, digits: rem.slice(0, c.digits) };
      }
    }
  }

  const digits = str.replace(/\D/g, "");

  // Starts with current country's dial code and is longer than digits
  if (digits.length > currentCountry.digits && digits.startsWith(currentCountry.dialCode)) {
    let rem = digits.slice(currentCountry.dialCode.length).replace(/^0+/, "");
    return { targetCountry: currentCountry, digits: rem.slice(0, currentCountry.digits) };
  }

  // Check any known country dial code if string length == dialCode + digits
  const sorted = [...COUNTRIES].sort((a, b) => b.dialCode.length - a.dialCode.length);
  for (const c of sorted) {
    if (digits.startsWith(c.dialCode) && digits.length === c.dialCode.length + c.digits) {
      let rem = digits.slice(c.dialCode.length);
      return { targetCountry: c, digits: rem.slice(0, c.digits) };
    }
  }

  // Trunk 0
  if (digits.startsWith("0") && digits.length > currentCountry.digits) {
    let rem = digits.replace(/^0+/, "");
    return { targetCountry: currentCountry, digits: rem.slice(0, currentCountry.digits) };
  }

  return { targetCountry: currentCountry, digits: digits.slice(0, currentCountry.digits) };
}

export interface PhoneInputProps {
  value?: string;
  onChange: (fullFormatted: string, rawDigits: string, countryCode: string) => void;
  placeholder?: string;
  defaultCountry?: string;
  disabled?: boolean;
  required?: boolean;
  testid?: string;
  className?: string;
}

export const PhoneInput: React.FC<PhoneInputProps> = ({
  value = "",
  onChange,
  placeholder,
  defaultCountry = "+91",
  disabled = false,
  required = false,
  testid = "phone-input",
  className = ""
}) => {
  const [selectedCountry, setSelectedCountry] = useState<Country>(() => {
    return parsePhoneNumber(value, defaultCountry).country;
  });
  const [digits, setDigits] = useState<string>(() => {
    return parsePhoneNumber(value, defaultCountry).digits;
  });

  // Sync when prop value changes from outside
  useEffect(() => {
    const parsed = parsePhoneNumber(value, defaultCountry);
    setSelectedCountry(parsed.country);
    setDigits(parsed.digits);
  }, [value, defaultCountry]);

  const emit = (country: Country, newDigits: string) => {
    const cleaned = newDigits.replace(/\D/g, "").slice(0, country.digits);
    setDigits(cleaned);
    const full = cleaned ? `${country.code} ${cleaned}` : "";
    onChange(full, cleaned, country.code);
  };

  const handleCountryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const code = e.target.value;
    const found: Country = COUNTRIES.find((c) => c.code === code) || DEFAULT_COUNTRY;
    setSelectedCountry(found);
    // Trim digits if new country has shorter digit length
    const trimmed = digits.slice(0, found.digits);
    emit(found, trimmed);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Strictly numeric only
    const val = e.target.value.replace(/\D/g, "").slice(0, selectedCountry.digits);
    emit(selectedCountry, val);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text") || "";
    const extracted = extractMobileDigitsOnly(pasted, selectedCountry);
    setSelectedCountry(extracted.targetCountry);
    emit(extracted.targetCountry, extracted.digits);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Allow navigation, delete, backspace, tab, copy, paste, etc.
    const allowedKeys = [
      "Backspace", "Delete", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown",
      "Home", "End", "Tab", "Enter"
    ];
    if (
      allowedKeys.includes(e.key) ||
      (e.ctrlKey || e.metaKey) // Allow Ctrl+A, Ctrl+C, Ctrl+V, etc.
    ) {
      return;
    }
    // Block non-digit keys
    if (!/^\d$/.test(e.key)) {
      e.preventDefault();
      return;
    }
    // Block if max length reached and no text is selected
    const input = e.currentTarget;
    const selectionLength = (input.selectionEnd ?? 0) - (input.selectionStart ?? 0);
    if (digits.length >= selectedCountry.digits && selectionLength === 0) {
      e.preventDefault();
    }
  };

  const defaultPlaceholder = placeholder || `e.g. ${"9".repeat(Math.min(selectedCountry.digits, 10))}`;
  const isComplete = digits.length === selectedCountry.digits;

  return (
    <div className={`phone-input-wrapper ${className}`}>
      <div className="phone-input-group">
        <select
          className="phone-country-select"
          value={selectedCountry.code}
          onChange={handleCountryChange}
          disabled={disabled}
          title={`Select Country Code (Current: ${selectedCountry.name} ${selectedCountry.code})`}
          data-testid={`${testid}-country`}
        >
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.flag} {c.code}
            </option>
          ))}
        </select>
        <div className="phone-number-field-wrap">
          <input
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            className="phone-number-input"
            data-testid={testid}
            placeholder={defaultPlaceholder}
            value={digits}
            maxLength={selectedCountry.digits}
            onChange={handleInputChange}
            onPaste={handlePaste}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            required={required}
          />
          {digits.length > 0 && !disabled && (
            <button
              type="button"
              className="phone-clear-btn"
              onClick={() => emit(selectedCountry, "")}
              title="Clear phone number"
            >
              ✕
            </button>
          )}
        </div>
      </div>
      <div className="phone-input-helper">
        <span className={isComplete ? "helper-valid" : "helper-info"}>
          {isComplete ? "✓ " : ""}{selectedCountry.flag} {selectedCountry.name} ({selectedCountry.code}) · {selectedCountry.digits} digits ({digits.length}/{selectedCountry.digits})
        </span>
      </div>
    </div>
  );
};

export default PhoneInput;
