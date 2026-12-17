// Where a learner says they already learned a course.
// "platform" sources are checked with a pre-assessment.
// "institution" sources are checked by an admin against a credential ID and proof.
// verifyUrlPattern is stored now so automatic verification can be added later (PLAN §3.1).

export const PROVIDERS = [
  { id: "coursera", name: "Coursera", type: "platform", verifyUrlPattern: "https://www.coursera.org/account/accomplishments/verify/*" },
  { id: "edx", name: "edX", type: "platform", verifyUrlPattern: "https://courses.edx.org/certificates/*" },
  { id: "udemy", name: "Udemy", type: "platform", verifyUrlPattern: "https://www.udemy.com/certificate/*" },
  { id: "nptel", name: "NPTEL", type: "platform", verifyUrlPattern: "https://nptel.ac.in/noc/E_Certificate/*" },
  { id: "linkedin-learning", name: "LinkedIn Learning", type: "platform" },
  { id: "google", name: "Google (Grow with Google, Skillshop)", type: "platform" },
  { id: "microsoft-learn", name: "Microsoft Learn", type: "platform", verifyUrlPattern: "https://learn.microsoft.com/api/credentials/share/*" },
  { id: "aws-skill-builder", name: "AWS Skill Builder", type: "platform" },
  { id: "ibm-skillsbuild", name: "IBM SkillsBuild", type: "platform" },
  { id: "infosys-springboard", name: "Infosys Springboard", type: "platform" },
  { id: "self-taught", name: "Self-taught / YouTube / books", type: "platform" },
  { id: "institution", name: "College or university course", type: "institution" },
];

export function providerById(id) {
  return PROVIDERS.find((provider) => provider.id === id) || null;
}

export function isInstitution(id) {
  return providerById(id)?.type === "institution";
}
