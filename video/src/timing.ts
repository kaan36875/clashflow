// Timing map of the screen recordings in public/scene-N.mp4.
// Derived from 1 fps frame extraction (CHECKPOINT 1). Times are in seconds of the
// source recording; boxes are in source pixels of the 1920x1080 recording.
// Boxes are approximate (±10 px) and meant for zoom targets and callout anchors.

export type Box = { x: number; y: number; w: number; h: number };

export type Moment = { t: number; what: string };

export type Target = {
  /** Where the element is on screen. */
  box: Box;
  /** Source time range in which the box is valid (page may scroll outside it). */
  from: number;
  to: number;
  note?: string;
};

export type Idle = { from: number; to: number; what: string };

export type SceneTiming = {
  file: string;
  durationSec: number;
  /** Visible area without the recording's black letterbox bars. */
  content: Box;
  moments: Moment[];
  targets: Record<string, Target>;
  /** Waiting stretches to speed up (3–4x) or cut. */
  idle: Idle[];
};

export const SCENE_2: SceneTiming = {
  file: 'scene-2.mp4',
  durationSec: 14.23,
  content: { x: 0, y: 78, w: 1920, h: 922 },
  moments: [
    { t: 0, what: 'Jira board of "Harbor View Medical Center", empty columns' },
    { t: 3.0, what: 'Click "BCF Coordination" project tab' },
    { t: 4.0, what: 'App loading ("Loading coordination status…")' },
    { t: 6.0, what: 'Overview: "BIM coordination, tracked in Jira" + three cards + "Where do I get a BCF file?"' },
  ],
  targets: {
    bcfTab: { box: { x: 1130, y: 203, w: 152, h: 30 }, from: 0, to: 14.2 },
    headline: { box: { x: 384, y: 305, w: 730, h: 55 }, from: 6, to: 14.2 },
    threeCards: { box: { x: 384, y: 382, w: 1400, h: 196 }, from: 6, to: 14.2 },
    cardWhatIsBcf: { box: { x: 384, y: 382, w: 456, h: 196 }, from: 6, to: 14.2 },
    cardDemo: { box: { x: 856, y: 382, w: 456, h: 196 }, from: 6, to: 14.2 },
    cardImport: { box: { x: 1328, y: 382, w: 456, h: 196 }, from: 6, to: 14.2 },
    whereToGetBcf: { box: { x: 384, y: 600, w: 1400, h: 152 }, from: 6, to: 14.2, note: 'Navisworks, BIMcollab, Solibri, Revit list' },
  },
  idle: [
    { from: 0, to: 3, what: 'Board idle before tab click' },
    { from: 4, to: 6, what: 'Page load' },
    { from: 7, to: 14.2, what: 'Static overview (cursor only) – freeze + zoom on cards' },
  ],
};

export const SCENE_3: SceneTiming = {
  file: 'scene-3.mp4',
  durationSec: 79.32,
  content: { x: 0, y: 84, w: 1920, h: 912 },
  moments: [
    { t: 0, what: 'Overview with three cards' },
    { t: 3.0, what: 'Click "Load demo project"' },
    { t: 4.0, what: '"Comparing with Jira…" progress' },
    { t: 6.0, what: 'Preview: round-1.bcfzip – New 25 / Changed 0 / Unchanged 0 / Not in this file 0; list with Topic, Storey, Discipline, BCF status' },
    { t: 7.0, what: 'Scrolls down through the 25 topics (Level 3 → Basement)' },
    { t: 14.0, what: 'Scrolls back to top' },
    { t: 17.5, what: 'Click "Import 25 topics"' },
    { t: 19.0, what: '"Starting import…"' },
    { t: 24.0, what: '"Creating and updating issues" progress bar (x / 25 topics)' },
    { t: 40.0, what: '"Attaching snapshots and viewpoints" progress bar' },
    { t: 74.0, what: '"Finishing up"' },
    { t: 75.0, what: 'Result: "Imported round-1.bcfzip – 25 created, 0 updated, 2 resolved, 0 closed, 0 unchanged. Took 56 s." Cards Created 25 / Updated 0 / Resolved 2 / Unchanged 0' },
  ],
  targets: {
    loadDemoButton: { box: { x: 881, y: 499, w: 406, h: 32 }, from: 0, to: 3.5 },
    previewTitle: { box: { x: 384, y: 305, w: 560, h: 50 }, from: 6, to: 7, note: '"Preview: round-1.bcfzip · BCF 2.1 · 25 topics …"' },
    previewCounts: { box: { x: 384, y: 378, w: 1400, h: 107 }, from: 6, to: 7 },
    newCount: { box: { x: 384, y: 378, w: 338, h: 107 }, from: 6, to: 7 },
    snapshotColumn: { box: { x: 384, y: 695, w: 74, h: 300 }, from: 6, to: 7, note: 'thumbnail column (no header text); also visible 16–18 s' },
    storeyColumn: { box: { x: 1225, y: 665, w: 120, h: 330 }, from: 6, to: 7 },
    disciplineColumn: { box: { x: 1395, y: 665, w: 200, h: 330 }, from: 6, to: 7 },
    listScrolled: { box: { x: 384, y: 260, w: 1400, h: 735 }, from: 8, to: 13, note: 'Rows Clash 06–19, Level 3→Basement, Storey col x≈1232, Discipline x≈1400' },
    importButton: { box: { x: 1658, y: 314, w: 126, h: 32 }, from: 16, to: 18 },
    progressCard: { box: { x: 384, y: 305, w: 1400, h: 110 }, from: 19, to: 74.9 },
    resultBanner: { box: { x: 384, y: 306, w: 1400, h: 80 }, from: 75, to: 79.3 },
    resultCards: { box: { x: 384, y: 410, w: 1400, h: 87 }, from: 75, to: 79.3 },
    createdCard: { box: { x: 384, y: 410, w: 338, h: 87 }, from: 75, to: 79.3, note: 'Created 25' },
  },
  idle: [
    { from: 0, to: 3, what: 'Overview idle before click' },
    { from: 4, to: 6, what: 'Comparing with Jira' },
    { from: 15, to: 17.5, what: 'Idle at preview top' },
    { from: 19, to: 74.9, what: 'Import progress (56 s!) – run at 4x or cut down to ~4 s, then freeze on result' },
  ],
};

export const SCENE_4: SceneTiming = {
  file: 'scene-4.mp4',
  durationSec: 32.65,
  content: { x: 0, y: 82, w: 1920, h: 916 },
  moments: [
    { t: 0, what: 'Jira project Summary page (25 created, 25 work items donut)' },
    { t: 3.0, what: 'Click "Board" tab' },
    { t: 4.0, what: 'Board with Clash cards (To Do / In Progress / Done)' },
    { t: 7.5, what: 'Click card "Clash 01" → issue HVMC-1 opens as modal' },
    { t: 8.0, what: 'Issue view: description, attachments (bcf-snapshot…png, bcf-viewpoint…bcfv), activity' },
    { t: 9.5, what: 'Open app menu, choose "BCF Topic"' },
    { t: 14.0, what: 'BCF Topic panel loading' },
    { t: 16.0, what: 'Snapshot appears (beam/duct with red clash ring)' },
    { t: 17.0, what: 'Snapshot fully in view + tags Clash · Open · Level 3 · Structural × MEP' },
    { t: 23.0, what: 'Scrolls: Elements (2) with IFC GUIDs + Camera' },
    { t: 28.0, what: 'Click "Copy GUIDs"' },
    { t: 30.0, what: 'Revision history: "Comments added", "Created from BCF · round-1.bcfzip"' },
  ],
  targets: {
    boardTab: { box: { x: 561, y: 203, w: 70, h: 30 }, from: 0, to: 3.5 },
    issueModal: { box: { x: 320, y: 138, w: 1280, h: 800 }, from: 8, to: 32.6 },
    snapshot: { box: { x: 361, y: 357, w: 740, h: 338 }, from: 17, to: 22.9 },
    topicTags: { box: { x: 361, y: 712, w: 240, h: 24 }, from: 17, to: 22.9 },
    ifcGuids: { box: { x: 361, y: 598, w: 740, h: 160 }, from: 25.5, to: 29.5, note: 'Elements (2): IfcDuctSegment, IfcBeam + GUID box + Copy GUIDs' },
    camera: { box: { x: 361, y: 788, w: 740, h: 122 }, from: 25.5, to: 29.5, note: 'Perspective, field of view 60°, position, direction' },
    revisionHistory: { box: { x: 361, y: 740, w: 740, h: 125 }, from: 30.5, to: 32.6 },
    cameraAfterScroll: { box: { x: 361, y: 588, w: 740, h: 122 }, from: 30.5, to: 32.6 },
  },
  idle: [
    { from: 0, to: 3, what: 'Summary page idle' },
    { from: 4, to: 7.5, what: 'Board idle' },
    { from: 9, to: 16, what: 'App-menu fiddling + panel load – speed up 3–4x' },
    { from: 18, to: 22.9, what: 'Static snapshot – freeze + zoom' },
  ],
};

export const SCENE_5: SceneTiming = {
  file: 'scene-5.mp4',
  durationSec: 64.34,
  content: { x: 0, y: 82, w: 1920, h: 916 },
  moments: [
    { t: 0, what: 'Overview, round-1 state: Open 23, New this round 25, heatmap "Open issues by storey and discipline"' },
    { t: 3.5, what: 'Click "Import" sub-tab' },
    { t: 4.0, what: 'Import landing: drop zone, "Load demo round 1 / round 2"' },
    { t: 7.0, what: 'Click "Load demo round 2"' },
    { t: 8.0, what: '"Comparing with Jira…"' },
    { t: 10.0, what: 'Preview: round-2.bcfzip – New 4 / Changed 9 / Unchanged 15 / Not in this file 1; "Import 13 topics"' },
    { t: 24.5, what: 'Click "Changed (9)" tab – Changes column: "Status: To Do → Resolved", "+ 1 new comment"' },
    { t: 32.0, what: 'Click "Not in file (1)" – HVMC-23 "Clash 23: Wall W-R-20 …" with Close checkbox' },
    { t: 38.0, what: 'Click "Import 13 topics"' },
    { t: 39.0, what: 'Import progress (Starting / Creating and updating / Attaching snapshots / Finishing up)' },
    { t: 62.0, what: 'Result: "Imported round-2.bcfzip – 4 created, 9 updated, 5 resolved, 0 closed, 15 unchanged. Took 22 s."' },
  ],
  targets: {
    heatmapRound1: { box: { x: 384, y: 508, w: 1400, h: 372 }, from: 0, to: 3.4, note: 'round-1 data; for round-2 heatmap use SCENE_7 0–2 s' },
    previewCounts: { box: { x: 384, y: 377, w: 1400, h: 107 }, from: 10, to: 31 },
    newCard: { box: { x: 384, y: 377, w: 338, h: 107 }, from: 10, to: 31 },
    changedCard: { box: { x: 738, y: 377, w: 338, h: 107 }, from: 10, to: 31 },
    unchangedCard: { box: { x: 1092, y: 377, w: 338, h: 107 }, from: 10, to: 31 },
    notInFileCard: { box: { x: 1446, y: 377, w: 338, h: 107 }, from: 10, to: 31 },
    changesColumn: { box: { x: 1530, y: 665, w: 254, h: 330 }, from: 25, to: 31 },
    changedRows: { box: { x: 384, y: 695, w: 1400, h: 300 }, from: 25, to: 31 },
    notInFileRow: { box: { x: 384, y: 590, w: 1400, h: 52 }, from: 32.5, to: 37.9, note: 'page scrolled up ~104 px here' },
    resultBanner: { box: { x: 384, y: 200, w: 1400, h: 80 }, from: 62, to: 64.3 },
    resultCards: { box: { x: 384, y: 305, w: 1400, h: 87 }, from: 62, to: 64.3 },
  },
  idle: [
    { from: 0, to: 3.4, what: 'Overview (round 1) idle' },
    { from: 4, to: 7, what: 'Import landing idle' },
    { from: 8, to: 10, what: 'Comparing' },
    { from: 11, to: 24.4, what: 'Static preview ~13 s – freeze + counters' },
    { from: 39, to: 61.9, what: 'Import progress ~23 s – 4x or cut' },
  ],
};

export const SCENE_6: SceneTiming = {
  file: 'scene-6.mp4',
  durationSec: 99.85,
  content: { x: 0, y: 86, w: 1920, h: 908 },
  moments: [
    { t: 0, what: 'Overview round-2 (Open 22, New 4, Resolved 5, Overdue 0, All 29) with Rovo panel "BIM Coordination Assistant" open on the right' },
    { t: 3.0, what: 'Typing question 1: "What\'s new this week?"' },
    { t: 7.5, what: 'Send' },
    { t: 8.0, what: 'Thinking: "Analyzing: Reviewing your question", "Invoking tool: Summarize coordination status"' },
    { t: 14.0, what: 'Answer streams: New this round (4) HVMC-26..29, Resolved/Closed (5) HVMC-1, -3, -11, -17, -22' },
    { t: 21.0, what: 'Answer finished: "Next step: Shall I create the coordination meeting report in Confluence? …"' },
    { t: 23.0, what: 'Typing question 2 (Turkish): "Level 3\'teki yapı-MEP çakışmalarından kimin üstünde kaç tane var?"' },
    { t: 36.5, what: 'Send' },
    { t: 37.0, what: 'Thinking: "Invoking tool: Search BCF issues"' },
    { t: 42.0, what: 'Turkish answer streams: "Atanmamış (Unassigned): 4" – HVMC-2, -4, -26, -27' },
    { t: 47.0, what: 'Answer finished: "Bu konuları ilgili kişilere atamamı ister misiniz?" + Turkish suggestions' },
    { t: 49.0, what: 'Typing question 3: "Create this week\'s coordination report in space COORD"' },
    { t: 59.5, what: 'Send' },
    { t: 60.0, what: 'Thinking' },
    { t: 66.0, what: '"Please review" card: Create coordination report · Confluence space key: COORD' },
    { t: 67.0, what: 'Click "Confirm selected"' },
    { t: 68.0, what: 'Thinking: "Invoking tool: Create coordination report"' },
    { t: 75.0, what: 'Answer: "This week\'s coordination report has been created in Confluence:" + link; includes 4 new issues, 5 resolved issues, live list' },
    { t: 78.0, what: 'Click Confluence link' },
    { t: 79.0, what: 'Confluence loading (white / sidebar)' },
    { t: 83.0, what: 'Confluence page "Coordination meeting – HVMC – 2026-11-28": info panel, Summary lozenges, storey × discipline table' },
    { t: 86.0, what: 'Scroll: New this round, Resolved this round, Overdue, Live list of open issues (Jira macro), Decisions and actions' },
  ],
  targets: {
    chatPanel: { box: { x: 1482, y: 135, w: 438, h: 860 }, from: 0, to: 79 },
    chatInput: { box: { x: 1500, y: 845, w: 402, h: 110 }, from: 0, to: 79 },
    q1Typed: { box: { x: 1500, y: 855, w: 402, h: 40 }, from: 3, to: 7.5, note: '"What\'s new this week?"' },
    a1IssueKeys: { box: { x: 1518, y: 240, w: 360, h: 290 }, from: 20, to: 23, note: 'Resolved/Closed list with bold HVMC keys' },
    a1NextStep: { box: { x: 1518, y: 540, w: 360, h: 75 }, from: 20, to: 23 },
    q2Bubble: { box: { x: 1570, y: 200, w: 320, h: 70 }, from: 37, to: 41 },
    a2Turkish: { box: { x: 1508, y: 190, w: 370, h: 380 }, from: 47, to: 49 },
    a2Suggestions: { box: { x: 1498, y: 648, w: 330, h: 110 }, from: 47, to: 49 },
    reviewCard: { box: { x: 1510, y: 340, w: 366, h: 240 }, from: 66, to: 67.5 },
    confirmButton: { box: { x: 1647, y: 537, w: 138, h: 32 }, from: 66, to: 67.5 },
    reportAnswer: { box: { x: 1508, y: 395, w: 370, h: 320 }, from: 75.5, to: 78 },
    confluenceTitle: { box: { x: 732, y: 240, w: 560, h: 45 }, from: 83, to: 85.5 },
    confluenceSummary: { box: { x: 732, y: 375, w: 760, h: 200 }, from: 83, to: 85.5 },
    confluenceTable: { box: { x: 392, y: 600, w: 1440, h: 322 }, from: 83, to: 85.5 },
    confluenceLiveList: { box: { x: 560, y: 260, w: 1300, h: 700 }, from: 94, to: 96, note: '"Live list of open issues" Jira table, approx.' },
  },
  idle: [
    { from: 0, to: 3, what: 'Idle before typing' },
    { from: 8, to: 14, what: 'Agent thinking – 4x' },
    { from: 23, to: 36.5, what: 'Slow typing of Turkish question – 3x' },
    { from: 37, to: 42, what: 'Agent thinking – 4x' },
    { from: 49, to: 59.5, what: 'Typing question 3 – 3x' },
    { from: 60, to: 66, what: 'Agent thinking – 4x' },
    { from: 68, to: 75, what: 'Agent creating report – 4x' },
    { from: 79, to: 83, what: 'Confluence page load – cut' },
  ],
};

export const SCENE_7: SceneTiming = {
  file: 'scene-7.mp4',
  durationSec: 55.82,
  content: { x: 0, y: 82, w: 1920, h: 916 },
  moments: [
    { t: 0, what: 'Overview round-2 state, full width, no chat panel (Open 22, New 4, Resolved 5, Overdue 0, All 29) + heatmap' },
    { t: 2.5, what: 'Click "Export" sub-tab' },
    { t: 3.0, what: '"Export to BCF 2.1" page with scope options' },
    { t: 7.0, what: 'Click "Export .bcfzip"' },
    { t: 8.0, what: 'Export progress (reading issues, downloading snapshots and viewpoints)' },
    { t: 23.0, what: '"Downloaded coordination-HVMC-2026-11-28.bcfzip – 29 topics exported as BCF 2.1. Re-importing this file into Jira changes nothing (the round trip is idempotent)."' },
    { t: 26.5, what: 'Click "Import" sub-tab (shows last round-2 result)' },
    { t: 36.5, what: 'Click "Import another file"' },
    { t: 38.0, what: 'Drop zone; file dragged in from browser downloads (40–42 s)' },
    { t: 43.0, what: '"Comparing with Jira…"' },
    { t: 45.0, what: 'Preview coordination-HVMC-2026-11-28.bcfzip – New 0 / Changed 0 / Unchanged 29 / Not in this file 0, button "Nothing to import"' },
  ],
  targets: {
    heatmapRound2: { box: { x: 384, y: 508, w: 1400, h: 372 }, from: 0, to: 2.4, note: 'best clean heatmap for narration 5.3' },
    heatmapCellL3StructMep: { box: { x: 1266, y: 658, w: 260, h: 40 }, from: 0, to: 2.4, note: 'approx; Level 3 × Structural × MEP' },
    exportHeader: { box: { x: 384, y: 305, w: 1200, h: 50 }, from: 3, to: 23 },
    exportOptions: { box: { x: 384, y: 378, w: 1400, h: 194 }, from: 3, to: 26 },
    exportButton: { box: { x: 409, y: 514, w: 107, h: 32 }, from: 3, to: 7.5 },
    downloadedBanner: { box: { x: 384, y: 596, w: 1400, h: 80 }, from: 23, to: 26.4 },
    reimportTitle: { box: { x: 384, y: 305, w: 460, h: 45 }, from: 45, to: 55.8 },
    reimportCounts: { box: { x: 384, y: 378, w: 1400, h: 107 }, from: 45, to: 55.8 },
    zeroNewZeroChanged: { box: { x: 384, y: 378, w: 692, h: 107 }, from: 45, to: 55.8, note: 'New 0 + Changed 0' },
    nothingToImport: { box: { x: 1647, y: 314, w: 137, h: 32 }, from: 45, to: 55.8 },
  },
  idle: [
    { from: 3, to: 7, what: 'Export page idle' },
    { from: 8, to: 23, what: 'Export progress 15 s – 4x or cut' },
    { from: 27, to: 36.5, what: 'Old import result idle – cut' },
    { from: 43, to: 45, what: 'Comparing' },
    { from: 46, to: 55.8, what: 'Static 0/0/29/0 preview – freeze + hard zoom' },
  ],
};

export const SCENES = {
  2: SCENE_2,
  3: SCENE_3,
  4: SCENE_4,
  5: SCENE_5,
  6: SCENE_6,
  7: SCENE_7,
} as const;
