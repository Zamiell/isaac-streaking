const DEFAULT_SITE_URL =
  process.env["VERCEL_ENV"] === "production"
    ? "https://www.isaacstreaking.com"
    : "http://localhost:3000";

/** Only for code that runs on the server. */
export const SITE_URL = process.env["SITE_URL"] ?? DEFAULT_SITE_URL;

export const DISCORD_URL = "https://discord.gg/GwhUeQjHTF";

/** The spreadsheet that the moderators also maintain. */
export const SPREADSHEET_URL =
  "https://docs.google.com/spreadsheets/d/15SfeOv0HR6Rhp1drxTbS34DhLDR7g-tMIiDftjnucgs";
