// Generated from video-src/invideo/narration-info.txt + ffprobe/silencedetect (-45 dB).
// Text is verbatim from narration-info.txt. Do not rewrite it.
// durationSec = file length; speechStartSec/speechEndSec = where the voice actually starts/ends
// (the files contain leading/trailing silence padding).

export type Narration = {
  id: string;
  file: string;
  text: string;
  durationSec: number;
  speechStartSec: number;
  speechEndSec: number;
  /** Internal silences [start, end] in seconds, usually at punctuation. */
  pauses: [number, number][];
};

export const NARRATION: Narration[] = [
  {
    "id": "0.1",
    "file": "narration-0-1.mp3",
    "text": "Here's how we got there.",
    "durationSec": 1.411,
    "speechStartSec": 0,
    "speechEndSec": 1.411,
    "pauses": []
  },
  {
    "id": "0.2",
    "file": "narration-0-2.mp3",
    "text": "I'm a civil engineer on a Revit reinforcement modelling team.",
    "durationSec": 3.553,
    "speechStartSec": 0,
    "speechEndSec": 3.553,
    "pauses": []
  },
  {
    "id": "0.3",
    "file": "narration-0-3.mp3",
    "text": "On a building project, the structural, mechanical and architectural models collide in hundreds of places, and every week someone has to track who fixes which one.",
    "durationSec": 10.527,
    "speechStartSec": 0,
    "speechEndSec": 10.318,
    "pauses": [
      [
        1.205,
        1.454
      ],
      [
        6.292,
        6.671
      ],
      [
        7.591,
        7.794
      ]
    ]
  },
  {
    "id": "1.1",
    "file": "narration-1-1.mp3",
    "text": "Every week, BIM coordinators run clash detection and export the results as BCF, the open buildingSMART standard.",
    "durationSec": 7.497,
    "speechStartSec": 0,
    "speechEndSec": 7.203,
    "pauses": [
      [
        0.746,
        0.978
      ],
      [
        5.26,
        5.574
      ]
    ]
  },
  {
    "id": "1.2",
    "file": "narration-1-2.mp3",
    "text": "But Jira, where the rest of the project lives, treats a BCF file as just another attachment.",
    "durationSec": 7.497,
    "speechStartSec": 0.31,
    "speechEndSec": 5.704,
    "pauses": [
      [
        2.643,
        2.977
      ]
    ]
  },
  {
    "id": "1.3",
    "file": "narration-1-3.mp3",
    "text": "So coordination meetings run on screenshots and spreadsheets.",
    "durationSec": 7.497,
    "speechStartSec": 0.228,
    "speechEndSec": 3.559,
    "pauses": []
  },
  {
    "id": "2.1",
    "file": "narration-2-1.mp3",
    "text": "Clashflow makes BCF a first-class citizen in Jira.",
    "durationSec": 6.975,
    "speechStartSec": 0,
    "speechEndSec": 3.55,
    "pauses": []
  },
  {
    "id": "2.2",
    "file": "narration-2-2.mp3",
    "text": "You can import your own file from Navisworks, Solibri, BIMcollab or Revit, or try the demo project.",
    "durationSec": 6.975,
    "speechStartSec": 0.263,
    "speechEndSec": 6.975,
    "pauses": [
      [
        4.88,
        5.229
      ]
    ]
  },
  {
    "id": "3.1",
    "file": "narration-3-1.mp3",
    "text": "The file is parsed right in the browser.",
    "durationSec": 8.411,
    "speechStartSec": 0,
    "speechEndSec": 2.173,
    "pauses": []
  },
  {
    "id": "3.2",
    "file": "narration-3-2.mp3",
    "text": "Every topic gets its storey and discipline from the IFC elements, and the preview shows exactly what will happen before anything is created.",
    "durationSec": 8.411,
    "speechStartSec": 0.297,
    "speechEndSec": 8.103,
    "pauses": [
      [
        4.034,
        4.361
      ]
    ]
  },
  {
    "id": "3.3",
    "file": "narration-3-3.mp3",
    "text": "Import, and each clash becomes a Jira issue, with its snapshot, viewpoint, comments, status and due date.",
    "durationSec": 8.411,
    "speechStartSec": 0.265,
    "speechEndSec": 7.287,
    "pauses": [
      [
        0.763,
        1.051
      ],
      [
        3.132,
        3.389
      ],
      [
        5.071,
        5.313
      ]
    ]
  },
  {
    "id": "4.1",
    "file": "narration-4-1.mp3",
    "text": "On every issue, the BCF Topic panel shows the snapshot, the elements involved with their IFC GUIDs, the camera, and the full revision history.",
    "durationSec": 10.266,
    "speechStartSec": 0,
    "speechEndSec": 10.266,
    "pauses": [
      [
        1.172,
        1.508
      ],
      [
        3.942,
        4.316
      ],
      [
        7.271,
        7.6
      ],
      [
        8.185,
        8.462
      ]
    ]
  },
  {
    "id": "5.1",
    "file": "narration-5-1.mp3",
    "text": "A week later, the next clash run arrives.",
    "durationSec": 11.729,
    "speechStartSec": 0,
    "speechEndSec": 2.539,
    "pauses": [
      [
        0.835,
        1.095
      ]
    ]
  },
  {
    "id": "5.2",
    "file": "narration-5-2.mp3",
    "text": "Clashflow doesn't create duplicates. It compares the file with Jira: four new clashes, nine changed, five of them resolved, and one that disappeared from the model, which we can close.",
    "durationSec": 11.729,
    "speechStartSec": 0.338,
    "speechEndSec": 11.455,
    "pauses": [
      [
        2.209,
        2.538
      ],
      [
        4.208,
        4.696
      ],
      [
        5.786,
        6.03
      ],
      [
        6.89,
        7.114
      ],
      [
        8.285,
        8.537
      ]
    ]
  },
  {
    "id": "5.3",
    "file": "narration-5-3.mp3",
    "text": "If someone changed a field in both Jira and BCF, it asks before overwriting. The overview shows open issues by storey and discipline. One click opens them in Jira.",
    "durationSec": 11.729,
    "speechStartSec": 0.291,
    "speechEndSec": 11.157,
    "pauses": [
      [
        3.337,
        3.621
      ],
      [
        5.253,
        5.803
      ],
      [
        9.047,
        9.473
      ]
    ]
  },
  {
    "id": "6.1",
    "file": "narration-6-1.mp3",
    "text": "And in the meeting, just ask.",
    "durationSec": 18.207,
    "speechStartSec": 0,
    "speechEndSec": 1.909,
    "pauses": [
      [
        0.97,
        1.19
      ]
    ]
  },
  {
    "id": "6.2",
    "file": "narration-6-2.mp3",
    "text": "The BIM Coordination Assistant answers from real issue data, cites the issue keys, and never makes up numbers.",
    "durationSec": 11.285,
    "speechStartSec": 0.359,
    "speechEndSec": 6.716,
    "pauses": [
      [
        3.668,
        4.032
      ]
    ]
  },
  {
    "id": "6.3",
    "file": "narration-6-3.mp3",
    "text": "It even understands questions in Turkish.",
    "durationSec": 8.568,
    "speechStartSec": 0.214,
    "speechEndSec": 2.468,
    "pauses": []
  },
  {
    "id": "6.4",
    "file": "narration-6-4.mp3",
    "text": "Finally: create this week's report.",
    "durationSec": 6.975,
    "speechStartSec": 0.34,
    "speechEndSec": 2.652,
    "pauses": [
      [
        0.857,
        1.299
      ]
    ]
  },
  {
    "id": "6.5",
    "file": "narration-6-5.mp3",
    "text": "The agent writes the coordination meeting page to Confluence, with a live list of open issues.",
    "durationSec": 6.975,
    "speechStartSec": 0.356,
    "speechEndSec": 5.59,
    "pauses": [
      [
        3.382,
        3.583
      ]
    ]
  },
  {
    "id": "7.1",
    "file": "narration-7-1.mp3",
    "text": "Decisions go back to the modelling tools as BCF 2.1, with the original GUIDs.",
    "durationSec": 6.452,
    "speechStartSec": 0,
    "speechEndSec": 6.104,
    "pauses": [
      [
        4.113,
        4.395
      ]
    ]
  },
  {
    "id": "7.2",
    "file": "narration-7-2.mp3",
    "text": "Re-importing the export changes nothing. A true round trip.",
    "durationSec": 6.452,
    "speechStartSec": 0.27,
    "speechEndSec": 4.353,
    "pauses": [
      [
        2.603,
        3.079
      ]
    ]
  },
  {
    "id": "8.1",
    "file": "narration-8-1.mp3",
    "text": "Clashflow is built entirely on Forge and runs on Atlassian.",
    "durationSec": 7.21,
    "speechStartSec": 0,
    "speechEndSec": 3.865,
    "pauses": []
  },
  {
    "id": "8.2",
    "file": "narration-8-2.mp3",
    "text": "No external servers, and no data leaves your site.",
    "durationSec": 4.127,
    "speechStartSec": 0.278,
    "speechEndSec": 3.232,
    "pauses": []
  },
  {
    "id": "8.3",
    "file": "narration-8-3.mp3",
    "text": "Clashflow: BIM coordination, tracked in Jira.",
    "durationSec": 4.127,
    "speechStartSec": 0.311,
    "speechEndSec": 3.513,
    "pauses": [
      [
        0.954,
        1.333
      ],
      [
        2.366,
        2.612
      ]
    ]
  }
];

export const narrationById = (id: string): Narration => {
  const n = NARRATION.find((x) => x.id === id);
  if (!n) throw new Error(`Unknown narration ${id}`);
  return n;
};
