import { createRequire } from "node:module";
import { domainToASCII } from "node:url";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const domains = [
  ...new Set(
    [
      ...require("disposable-email-domains"),
      ...require("disposable-email-domains/wildcard.json"),
    ]
      .filter((s) => /^[\p{L}\p{N}.-]+$/u.test(s))
      .map((s) => domainToASCII(s.toLowerCase()))
      .filter((s) => s.length <= 253 && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s)),
  ),
].sort();
if (
  domains.length < 10000 ||
  !domains.includes("mailinator.com") ||
  ["gmail.com", "outlook.com", "yahoo.com", "icloud.com", "hotmail.com"].some(
    (d) => domains.includes(d),
  )
)
  throw Error("Review domain data before importing");
let sql = "begin;\ndelete from public.blocked_domains;\n";
for (let i = 0; i < domains.length; i += 1000)
  sql +=
    "insert into public.blocked_domains(domain) values " +
    domains
      .slice(i, i + 1000)
      .map((d) => "('" + d + "')")
      .join(",") +
    ";\n";
writeFileSync("supabase/seed.sql", sql + "commit;\n");
writeFileSync("supabase/domains.csv", "domain\n" + domains.join("\n") + "\n");
console.log(domains.length, "domains prepared");
