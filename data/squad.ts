export const squad = [
  "Abu",
  "Thani",
  "Fadli",
  "Dahneem",
  "Niels",
  "Saif",
  "Affan",
  "Pablo",
  "Khalid",
  "Harith",
  "Jimmy",
  "Carl",
  "Amine",
  "Ronak",
].map((name) => ({
  id: name.toLowerCase().replace(/\s+/g, "-"),
  name,
}));
