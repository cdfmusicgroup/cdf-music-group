// Google sends Jason back here after he allows Gmail sending for the CRM.
"use strict";

const core = require("./_lib/crm-core");
const gmail = require("./_lib/crm-gmail");

module.exports = async function handler(req, res) {
  const url = new URL(req.url, "http://local");
  const back = (hash, cookies) => {
    res.statusCode = 302;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    if (cookies) res.setHeader("Set-Cookie", cookies);
    res.setHeader("Location", "/crm#" + hash);
    res.end();
  };
  try {
    if (!core.signedIn(req)) return back("gmail-failed");
    if (url.searchParams.get("error")) return back("gmail-cancelled");
    const cookies = await gmail.finish(req, url.searchParams.get("code"), url.searchParams.get("state"));
    return back("gmail-connected", cookies);
  } catch (e) {
    console.error("crm: gmail connect failed", e.message);
    return back(e.wrongAccount ? "gmail-wrong-account" : "gmail-failed", gmail.disconnectCookie());
  }
};
