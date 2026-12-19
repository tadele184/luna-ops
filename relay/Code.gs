// LUNA mail sender. Paste this into a new Apps Script project made in the Google Workspace account the LUNA app's
// emails should come from, put the key from the LUNA app in KEY, and deploy it as a web app (Execute as: Me,
// Who has access: Anyone). The LUNA server sends each email here with the key; anything without the key is refused.
var KEY = "PASTE THE KEY HERE";
function doPost(e) {
  var q = {}; try { q = JSON.parse(e.postData.contents); } catch (x) { q = {}; }
  var K = String(KEY).replace(/\s/g, ""), Q = String(q.key || "");
  if (K.length < 20) return out_({ ok: false, error: "no key in this script yet" });
  if (Q !== K) return out_({ ok: false, error: "wrong key: this script's key has " + K.length + " characters, the app sent " + Q.length });
  var ok = function (a) { return /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(String(a || "")); };
  var to = (q.to || []).filter(ok);
  if (!to.length || to.length > 25 || !q.subject || !q.html) return out_({ ok: false, error: "missing or too many recipients" });
  var o = { to: to.join(","), subject: String(q.subject).slice(0, 250), htmlBody: String(q.html), name: String(q.name || "LUNA Slaughterhouse App").replace(/[<>"\r\n]/g, "").slice(0, 60) };
  if (ok(q.replyTo)) o.replyTo = q.replyTo;
  MailApp.sendEmail(o);
  return out_({ ok: true, from: Session.getEffectiveUser().getEmail() });
}
function doGet() { return out_({ ok: true, app: "LUNA mail sender" }); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
