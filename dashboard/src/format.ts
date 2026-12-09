import type { Decision, Status } from "./api";

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export const money = (amount: number) => dollars.format(amount);

export const STATUS_LABELS: Record<Status, string> = {
  waiting: "Waiting",
  in_progress: "In progress",
  awaiting_sign_off: "Waiting for sign-off",
  decided: "Decided",
};

export const DECISION_LABELS: Record<Decision, string> = {
  approve: "Approved",
  decline: "Declined",
  refer: "Referred",
};

export const words = (value: string) => value.replaceAll("_", " ");

const counts = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export const tokens = (amount: number) => counts.format(amount);

// Model calls cost fractions of a cent, so small amounts need more digits.
export function preciseMoney(amount: number) {
  let digits = 2;
  if (amount > 0 && amount < 0.01) digits = 5;
  else if (amount > 0 && amount < 1) digits = 4;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount);
}
