export { cn } from "cn"

/** Formats a date in the browser's locale, e.g. "31 Dec 2026". */
export const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
