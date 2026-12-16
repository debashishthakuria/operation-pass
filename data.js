/* ============================================================
   OPERATION PASS — data model
   Exam schedule, subjects, chapters, and the initial plan.
   ============================================================ */

/* Examinations — 10:00 AM to 12:00 Noon.
   PCM-CS stream: English, Mathematics, Chemistry, Alternative English,
   Computer Science, Physics. */
const EXAMS = [
  { date: "2026-12-22", subject: "English" },
  { date: "2026-12-23", subject: "Mathematics" },
  { date: "2026-12-24", subject: "Chemistry" },
  { date: "2026-12-26", subject: "Alternative English" },
  { date: "2026-12-28", subject: "Computer Science" },
  { date: "2026-12-29", subject: "Physics" }
];

const EXAM_TIME = "10:00 AM – 12:00 Noon";

/* Six subjects. priority drives the badge on each subject page. */
const SUBJECTS = [
  {
    id: "math",
    name: "Mathematics",
    short: "Maths",
    code: "MTH",
    priority: "Critical",
    exam: "2026-12-23",
    chapters: [
      "Relations and Functions",
      "Inverse Trigonometric Functions",
      "Matrices",
      "Determinants",
      "Continuity and Differentiability",
      "Application of Derivatives",
      "Integrals",
      "Application of Integrals",
      "Differential Equations",
      "Vectors",
      "Three Dimensional Geometry",
      "Linear Programming",
      "Probability"
    ]
  },
  {
    id: "chem",
    name: "Chemistry",
    short: "Chem",
    code: "CHM",
    priority: "Critical",
    exam: "2026-12-24",
    chapters: [
      "Solutions",
      "Electrochemistry",
      "Chemical Kinetics",
      "d- and f-Block Elements",
      "Coordination Compounds",
      "Haloalkanes and Haloarenes",
      "Alcohols, Phenols and Ethers",
      "Aldehydes, Ketones and Carboxylic Acids",
      "Amines",
      "Biomolecules"
    ]
  },
  {
    id: "phys",
    name: "Physics",
    short: "Phys",
    code: "PHY",
    priority: "Critical",
    exam: "2026-12-29",
    chapters: [
      "Electric Charges and Fields",
      "Electrostatic Potential and Capacitance",
      "Current Electricity",
      "Moving Charges and Magnetism",
      "Magnetism and Matter",
      "Electromagnetic Induction",
      "Alternating Current",
      "Electromagnetic Waves",
      "Ray Optics and Optical Instruments",
      "Wave Optics",
      "Dual Nature of Radiation and Matter",
      "Atoms",
      "Nuclei",
      "Semiconductor Electronics"
    ]
  },
  {
    id: "eng",
    name: "English",
    short: "Eng",
    code: "ENG",
    priority: "High",
    exam: "2026-12-22",
    chapters: [
      "Prescribed prose chapters",
      "Prescribed poetry",
      "Writing section",
      "Grammar",
      "Reading comprehension",
      "Practice paper"
    ]
  },
  {
    id: "alteng",
    name: "Alternative English",
    short: "Alt Eng",
    code: "ALT",
    priority: "High",
    exam: "2026-12-26",
    chapters: [
      "Prose: A Cup of Tea",
      "Prose: The Voyage",
      "Prose: The Verger",
      "Prose: The Martyr's Corner",
      "Prose: Bina Kutir",
      "Poetry: Ozymandias of Egypt",
      "Poetry: Because I Could Not Stop for Death",
      "Poetry: Strange Meeting",
      "Poetry: The Solitude of Alexander Selkirk",
      "Poetry: The Lake Isle of Innisfree",
      "Poetry: Night of the Scorpion",
      "Grammar: Common Errors",
      "Grammar: Question Tags",
      "Conversational comprehension",
      "Essay writing"
    ]
  },
  {
    id: "cs",
    name: "Computer Science",
    short: "CS",
    code: "CSE",
    priority: "High",
    exam: "2026-12-28",
    chapters: [
      "Programming fundamentals",
      "Definitions and theory",
      "Output-based questions",
      "SQL / programming exercises",
      "Practice paper"
    ],
    note: "The Computer Science syllabus has not been shared yet. These are starter topics. Add, rename or delete chapters as the real list arrives."
  }
];

const SUBJECT_BY_ID = {};
SUBJECTS.forEach(function (s) { SUBJECT_BY_ID[s.id] = s; });

/* The initial preparation plan, 16 – 29 December.
   Tuple: [date, subjectId, task] */
const PLAN_VERSION = 2;

const PLAN_TASKS = [
  ["2026-12-16", "math", "Matrices: types, operations, multiplication and transpose"],
  ["2026-12-16", "chem", "Biomolecules"],
  ["2026-12-16", "chem", "d- and f-Block Elements"],
  ["2026-12-16", "phys", "Ray Optics: mirror formula and refraction"],

  ["2026-12-17", "math", "Matrices: types, operations, multiplication and transpose", { carried: "2026-12-16" }],
  ["2026-12-17", "chem", "Biomolecules", { carried: "2026-12-16" }],
  ["2026-12-17", "chem", "Coordination Compounds"],
  ["2026-12-17", "phys", "Ray Optics: mirror formula and refraction", { carried: "2026-12-16" }],
  ["2026-12-17", "eng", "Prescribed prose: 30 to 40 minutes", { optional: true }],

  ["2026-12-18", "math", "Determinants"],
  ["2026-12-18", "math", "Minors, cofactors and inverse of matrices"],
  ["2026-12-18", "chem", "Chemical Kinetics", { carried: "2026-12-16" }],
  ["2026-12-18", "chem", "Solutions"],
  ["2026-12-18", "phys", "Ray Optics: lenses and optical instruments"],
  ["2026-12-18", "eng", "Prescribed prose: 30 to 40 minutes", { optional: true }],

  ["2026-12-19", "math", "Continuity and Differentiability"],
  ["2026-12-19", "math", "Application of Derivatives, formulas first"],
  ["2026-12-19", "chem", "d- and f-Block Elements", { carried: "2026-12-16" }],
  ["2026-12-19", "chem", "Electrochemistry"],
  ["2026-12-19", "phys", "Semiconductor Electronics"],
  ["2026-12-19", "eng", "Prescribed poetry: 30 to 40 minutes", { optional: true }],

  ["2026-12-20", "math", "Linear Programming"],
  ["2026-12-20", "math", "Probability"],
  ["2026-12-20", "math", "Vectors and 3D Geometry, formulas first"],
  ["2026-12-20", "chem", "Basic organic chemistry"],
  ["2026-12-20", "chem", "Important organic reactions"],
  ["2026-12-20", "chem", "Quick revision: Coordination Compounds and d- and f-Block"],
  ["2026-12-20", "phys", "Dual Nature of Matter"],
  ["2026-12-20", "phys", "Atoms and Nuclei"],
  ["2026-12-20", "eng", "Writing skills and grammar: 30 to 40 minutes", { optional: true }],

  ["2026-12-21", "eng", "Prescribed prose chapters"],
  ["2026-12-21", "eng", "Prescribed poetry"],
  ["2026-12-21", "eng", "Writing section"],
  ["2026-12-21", "eng", "Grammar"],
  ["2026-12-21", "eng", "Reading comprehension"],
  ["2026-12-21", "eng", "One practice paper"],

  ["2026-12-22", "math", "Integrals"],
  ["2026-12-22", "math", "Applications of Integrals"],
  ["2026-12-22", "math", "Differential Equations"],
  ["2026-12-22", "math", "30 minute revision: Matrices and Determinants"],

  ["2026-12-23", "chem", "Electrochemistry"],
  ["2026-12-23", "chem", "Solutions revision"],
  ["2026-12-23", "chem", "Chemical Kinetics numericals"],

  ["2026-12-24", "alteng", "Read all prescribed prose chapters"],

  ["2026-12-25", "alteng", "Prose: A Cup of Tea"],
  ["2026-12-25", "alteng", "Prose: The Voyage"],
  ["2026-12-25", "alteng", "Prose: The Verger"],
  ["2026-12-25", "alteng", "Prose: The Martyr's Corner"],
  ["2026-12-25", "alteng", "Prose: Bina Kutir"],
  ["2026-12-25", "alteng", "Poetry: Ozymandias of Egypt"],
  ["2026-12-25", "alteng", "Poetry: Because I Could Not Stop for Death"],
  ["2026-12-25", "alteng", "Poetry: Strange Meeting"],
  ["2026-12-25", "alteng", "Poetry: The Solitude of Alexander Selkirk"],
  ["2026-12-25", "alteng", "Poetry: The Lake Isle of Innisfree"],
  ["2026-12-25", "alteng", "Poetry: Night of the Scorpion"],
  ["2026-12-25", "alteng", "Grammar: Common Errors"],
  ["2026-12-25", "alteng", "Grammar: Question Tags"],
  ["2026-12-25", "alteng", "Conversational comprehension"],
  ["2026-12-25", "alteng", "Essay writing"],

  ["2026-12-26", "cs", "Start Computer Science preparation"],

  ["2026-12-27", "cs", "Complete CS syllabus"],
  ["2026-12-27", "cs", "Programming"],
  ["2026-12-27", "cs", "Definitions and theory"],
  ["2026-12-27", "cs", "Output-based questions"],
  ["2026-12-27", "cs", "SQL / programming exercises"],
  ["2026-12-27", "cs", "One practice paper"],

  ["2026-12-28", "phys", "Electrostatics"],
  ["2026-12-28", "phys", "Current Electricity"],
  ["2026-12-28", "phys", "Important formulas"],

  ["2026-12-29", "phys", "Ray Optics"],
  ["2026-12-29", "phys", "Wave Optics"],
  ["2026-12-29", "phys", "Semiconductor Electronics"],
  ["2026-12-29", "phys", "Dual Nature"],
  ["2026-12-29", "phys", "Atoms and Nuclei"],
  ["2026-12-29", "phys", "Electrostatics"],
  ["2026-12-29", "phys", "Current Electricity"],
  ["2026-12-29", "phys", "Magnetism"],
  ["2026-12-29", "phys", "EMI and AC"],
  ["2026-12-29", "phys", "Electromagnetic Waves"]
];

/* Day-level notes for the planner, keyed by date. */
const DAY_NOTES = {
  "2026-12-16": "Day one. Start with Matrices: everything later builds on it.",
  "2026-12-21": "English only. Exam tomorrow, so nothing else today.",
  "2026-12-22": "English exam 10–12. Mathematics resumes in the afternoon.",
  "2026-12-23": "Mathematics exam 10–12. Chemistry in the afternoon.",
  "2026-12-24": "Chemistry exam 10–12. Read Alternative English prose tonight.",
  "2026-12-25": "Alternative English only. Exam tomorrow.",
  "2026-12-26": "Alternative English exam 10–12. Computer Science starts after.",
  "2026-12-27": "Computer Science day. Whole syllabus in one sitting.",
  "2026-12-28": "Computer Science exam 10–12. Physics after.",
  "2026-12-29": "Physics exam 10–12. Last paper. Morning revision only."
};

const STAGES = [
  { key: "learn", label: "Learn the basics" },
  { key: "practice", label: "Practise questions" },
  { key: "revise", label: "Revise" }
];

/* Understated lines, chosen by overall progress. */
const MOTIVATION = [
  { min: 100, line: "Every chapter is covered. Now sharpen what you have." },
  { min: 75, line: "Momentum is on your side. Protect it." },
  { min: 50, line: "Half the ground is taken. Keep the pace." },
  { min: 25, line: "Consistency beats panic." },
  { min: 1, line: "One chapter at a time." },
  { min: 0, line: "You don't need perfect preparation. You need execution." }
];

const TIMER_MODES = {
  focus: { label: "50 focus", seconds: 50 * 60, session: true },
  break: { label: "10 break", seconds: 10 * 60, session: false },
  short: { label: "25 short", seconds: 25 * 60, session: true }
};
