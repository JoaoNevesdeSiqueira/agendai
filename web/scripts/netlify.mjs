import { writeFile } from "node:fs/promises";

const origin = process.env.PUBLIC_API_ORIGIN;
if (
  !origin ||
  !/^https:\/\/[a-z0-9][a-z0-9-]*\.onrender\.com\/?$/.test(origin)
) {
  throw new Error(
    "Set PUBLIC_API_ORIGIN to the HTTPS origin of the Render service, without a path or credentials.",
  );
}
const proxy = "/api/* " + new URL(origin).origin + "/api/:splat 200!";
await writeFile(
  new URL("../dist/_redirects", import.meta.url),
  proxy + "\n/* /index.html 200\n",
);
