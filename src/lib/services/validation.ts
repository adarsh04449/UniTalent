export const SERVICE_TITLE_MIN = 5;
export const SERVICE_TITLE_MAX = 100;
export const SERVICE_DESCRIPTION_MIN = 20;
export const SERVICE_DESCRIPTION_MAX = 2000;
export const MAX_SERVICE_SKILLS = 5;

export const serviceWeekdays = [
  { value: 0, label: "Monday", shortLabel: "Mon" },
  { value: 1, label: "Tuesday", shortLabel: "Tue" },
  { value: 2, label: "Wednesday", shortLabel: "Wed" },
  { value: 3, label: "Thursday", shortLabel: "Thu" },
  { value: 4, label: "Friday", shortLabel: "Fri" },
  { value: 5, label: "Saturday", shortLabel: "Sat" },
  { value: 6, label: "Sunday", shortLabel: "Sun" },
] as const;

export type AvailabilitySlot = {
  day: number;
  startTime: string;
  endTime: string;
};

export const pricingUnits = ["hour", "project"] as const;
export type PricingUnit = (typeof pricingUnits)[number];

export type ServiceFormFields = {
  title: string;
  description: string;
  price: string;
  priceUnit: PricingUnit;
  availability: AvailabilitySlot[];
};

type ServiceValidationResult =
  | {
      data: Omit<ServiceFormFields, "availability"> & { priceCents: number };
      error?: never;
    }
  | { data?: never; error: string };

function normalizeText(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function normalizeSkillName(value: string) {
  return normalizeText(value).toLowerCase();
}

export function validateSkillNames(values: string[]) {
  if (values.length > MAX_SERVICE_SKILLS) {
    return { error: `Choose no more than ${MAX_SERVICE_SKILLS} skills.` };
  }

  const names = values.map(normalizeText);
  if (names.some((name) => name.length < 1 || name.length > 50)) {
    return { error: "Each skill must use between 1 and 50 characters." };
  }

  const normalized = names.map(normalizeSkillName);
  if (new Set(normalized).size !== normalized.length) {
    return { error: "Choose each skill only once." };
  }

  return { names };
}

export function isPricingUnit(value: string): value is PricingUnit {
  return pricingUnits.includes(value as PricingUnit);
}

function normalizeTime(value: string) {
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value);
  return match ? `${match[1]}:${match[2]}` : value;
}

export function validateAvailability(values: AvailabilitySlot[]) {
  if (!Array.isArray(values)) {
    return { error: "Choose valid days and times for availability." };
  }

  if (values.length === 0) return { slots: [] as AvailabilitySlot[] };

  if (values.length > serviceWeekdays.length) {
    return { error: "Choose each available day only once." };
  }

  if (
    values.some(
      (value) =>
        !value ||
        typeof value.day !== "number" ||
        typeof value.startTime !== "string" ||
        typeof value.endTime !== "string",
    )
  ) {
    return { error: "Choose valid days and times for availability." };
  }

  const slots = values.map((value) => ({
    day: value.day,
    startTime: normalizeTime(value.startTime),
    endTime: normalizeTime(value.endTime),
  }));
  const validDays = new Set(serviceWeekdays.map((day) => day.value));

  if (
    slots.some(
      (slot) =>
        !Number.isInteger(slot.day) ||
        !validDays.has(slot.day as (typeof serviceWeekdays)[number]["value"]),
    )
  ) {
    return { error: "Choose a valid day for availability." };
  }

  if (new Set(slots.map((slot) => slot.day)).size !== slots.length) {
    return { error: "Choose each available day only once." };
  }

  const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (
    slots.some(
      (slot) =>
        !timePattern.test(slot.startTime) ||
        !timePattern.test(slot.endTime) ||
        slot.startTime >= slot.endTime,
    )
  ) {
    return {
      error: "Each available day needs an end time after its start time.",
    };
  }

  return { slots: slots.sort((left, right) => left.day - right.day) };
}

export function formatAvailabilityTime(value: string) {
  const normalized = normalizeTime(value);
  const [hourValue, minute = "00"] = normalized.split(":");
  const hour = Number(hourValue);

  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return value;

  return `${hour % 12 || 12}:${minute} ${hour < 12 ? "AM" : "PM"}`;
}

export function parseUsdToCents(value: string) {
  const normalized = value.trim();

  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;

  const [dollars, fraction = ""] = normalized.split(".");
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, "0"));

  return Number.isSafeInteger(cents) && cents <= 2_147_483_647 ? cents : null;
}

export function centsToUsdInput(cents: number) {
  return (cents / 100).toFixed(2);
}

export function formatServicePrice(cents: number, unit: PricingUnit) {
  if (cents === 0) return "Free";

  const amount = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);

  return `${amount}/${unit === "hour" ? "hour" : "service"}`;
}

export function validateService(
  titleValue: string,
  descriptionValue: string,
  priceValue: string,
  priceUnitValue: string,
): ServiceValidationResult {
  const title = normalizeText(titleValue);
  const description = descriptionValue.trim();

  if (title.length < SERVICE_TITLE_MIN || title.length > SERVICE_TITLE_MAX) {
    return {
      error: `Use between ${SERVICE_TITLE_MIN} and ${SERVICE_TITLE_MAX} characters for the title.`,
    };
  }

  if (
    description.length < SERVICE_DESCRIPTION_MIN ||
    description.length > SERVICE_DESCRIPTION_MAX
  ) {
    return {
      error: `Use between ${SERVICE_DESCRIPTION_MIN} and ${SERVICE_DESCRIPTION_MAX} characters for the description.`,
    };
  }

  const priceCents = parseUsdToCents(priceValue);
  if (priceCents === null) {
    return { error: "Enter a valid USD price with no more than two decimals." };
  }

  if (!isPricingUnit(priceUnitValue)) {
    return { error: "Choose whether the price is per hour or per service." };
  }

  return {
    data: {
      title,
      description,
      price: priceValue.trim(),
      priceCents,
      priceUnit: priceUnitValue,
    },
  };
}
