/* One place for national contact details. Edit here; every page reads it. */
window.YPA = {
  name: "Young Patriots of America",
  domain: "https://youngpatriotsofamerica.org",
  xHandle: "YPsOfAmerica",            // national X account (from the current site)
  xId: "2108366535592964096",         // numeric id, used for the "DM on X" link
  // Where chapter applications go. This is the applications inbox the current site uses.
  applicationsEmail: "ypapplications@gmail.com",
  // TODO(owner): the current site publishes no general national contact email.
  // Add one here (e.g. "hello@youngpatriotsofamerica.org") and it replaces the
  // applications address on the Join and Contact page and in the footer.
  generalEmail: "",
  // Optional: another chapter's page. Used by the "Coming soon: War Map" teaser.
  warMapPreviewUrl: "https://youngpatriotsnc.com/war_map/"
};
window.YPA.contactEmail = window.YPA.generalEmail || window.YPA.applicationsEmail;
