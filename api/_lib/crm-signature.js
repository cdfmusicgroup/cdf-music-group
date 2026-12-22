// Jason's email signature, as it appears in his sent mail from jason@cdfmusicgroup.com.
// Change it here and every email the CRM drafts or sends picks it up.
"use strict";

const SIGNATURE = {
  name: "Jason Mlakar",
  title: "Founder & Creative Director",
  company: "CDF Music Group",
  email: "jason@cdfmusicgroup.com",
  site: { label: "www.cdfmusicgroup.com", url: "https://www.cdfmusicgroup.com/" },
  social: [
    { label: "YouTube", url: "https://www.youtube.com/@CDFmusicgroup" },
    { label: "Instagram", url: "https://www.instagram.com/cdfmusicgroup" },
    { label: "Facebook", url: "https://www.facebook.com/profile.php?id=61581557305077" },
    { label: "Spotify", url: "https://open.spotify.com/show/1cUt0AZMlUQqe6rze3kmJK" },
  ],
};

// Plain text, for Gmail's compose link and the text part of sent mail.
function signatureText() {
  const s = SIGNATURE;
  return ["--", s.name, s.title, s.company, s.email, s.site.label, ...s.social.map((x) => `${x.label}: ${x.url}`)].join("\n");
}

function esc(v) {
  return String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// HTML, matching the look of the signature in his Gmail.
function signatureHtml() {
  const s = SIGNATURE;
  const p = (size, color, margin, inner, bold) =>
    `<p style="font-family:Arial,sans-serif;margin:${margin};font-size:${size}px;${bold ? "font-weight:bold;" : ""}color:${color}">${inner}</p>`;
  const a = (url, label, gap) => `<a href="${esc(url)}" style="${gap ? "margin-right:10px;" : ""}font-family:Arial,sans-serif;color:rgb(0,0,0)">${esc(label)}</a>`;
  return (
    '<div class="gmail_signature">' +
    p(15, "rgb(0,0,0)", "0 0 2px", esc(s.name), true) +
    p(13, "rgb(68,68,68)", "0 0 2px", esc(s.title)) +
    p(13, "rgb(68,68,68)", "0 0 8px", esc(s.company)) +
    p(13, "rgb(34,34,34)", "0 0 2px", a("mailto:" + s.email, s.email)) +
    p(13, "rgb(34,34,34)", "0 0 8px", a(s.site.url, s.site.label)) +
    p(12, "rgb(34,34,34)", "0 0 6px", s.social.map((x, i) => a(x.url, x.label, i < s.social.length - 1)).join("")) +
    "</div>"
  );
}

// The message as HTML: his text with line breaks kept, then the signature.
function messageHtml(body) {
  const text = esc(body).replace(/\r?\n/g, "<br>");
  return `<div style="font-family:Arial,sans-serif;font-size:14px;color:rgb(34,34,34)">${text}</div><br>${signatureHtml()}`;
}

module.exports = { SIGNATURE, signatureText, signatureHtml, messageHtml };
