// The GDE Armory is a website of its own. It sends requests to /api/custom-request (with the form token from /api/contact?token) and guns that are bought to /api/create-authorize-payment. Only the addresses in ORIGINS may do that from a browser.
// armory(request, response) returns true when the request was only the browser asking for permission (OPTIONS) and is answered. armory.home(request) = the Armory's address when the buyer comes from there: Authorize.net sends them back to it.
const ORIGINS = ["https://gdedesign.com"];
module.exports = function armory(request, response) {
  const origin = request.headers.origin; response.setHeader("Vary", "Origin");
  if (!ORIGINS.includes(origin)) return false;
  response.setHeader("Access-Control-Allow-Origin", origin);
  if (request.method !== "OPTIONS") return false;
  response.setHeader("Access-Control-Allow-Methods", "GET, POST"); response.setHeader("Access-Control-Allow-Headers", "Content-Type"); response.setHeader("Access-Control-Max-Age", "86400");
  response.status(204).end(); return true;
};
module.exports.home = (request) => (ORIGINS.includes(request.headers.origin) ? request.headers.origin : "");
