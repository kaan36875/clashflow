// Pure data model for BCF (BIM Collaboration Format) archives.
// Shared by the browser (Custom UI) and Node (tests, tools). No platform APIs.

export type BcfVersion = '2.0' | '2.1' | '3.0';

export type Vec3 = [number, number, number];

export interface BcfComponent {
  ifcGuid?: string;
  originatingSystem?: string;
  authoringToolId?: string;
}

export interface BcfCamera {
  type: 'perspective' | 'orthogonal';
  viewPoint: Vec3;
  direction: Vec3;
  up: Vec3;
  /** Perspective cameras only (degrees). */
  fov?: number;
  /** Orthogonal cameras only. */
  viewToWorldScale?: number;
  aspectRatio?: number;
}

export interface BcfLine {
  start: Vec3;
  end: Vec3;
}

export interface BcfClippingPlane {
  location: Vec3;
  direction: Vec3;
}

export interface BcfColoring {
  /** ARGB or RGB hex string, e.g. "FFFF0000". */
  color: string;
  components: BcfComponent[];
}

export interface BcfViewSetupHints {
  spacesVisible?: boolean;
  spaceBoundariesVisible?: boolean;
  openingsVisible?: boolean;
}

export interface BcfVisInfo {
  guid?: string;
  camera?: BcfCamera;
  components: {
    viewSetupHints?: BcfViewSetupHints;
    selection: BcfComponent[];
    visibility: { defaultVisibility: boolean; exceptions: BcfComponent[] };
    coloring: BcfColoring[];
  };
  lines: BcfLine[];
  clippingPlanes: BcfClippingPlane[];
}

export interface BcfViewpoint {
  guid: string;
  /** File name of the .bcfv inside the topic folder. */
  viewpointFile?: string;
  /** File name of the snapshot inside the topic folder. */
  snapshotFile?: string;
  index?: number;
  visinfo?: BcfVisInfo;
  /** Raw snapshot bytes (PNG or JPEG). */
  snapshot?: Uint8Array;
}

export interface BcfComment {
  guid: string;
  date: string;
  author: string;
  comment: string;
  viewpointGuid?: string;
  modifiedDate?: string;
  modifiedAuthor?: string;
}

export interface BcfHeaderFile {
  ifcProject?: string;
  ifcSpatialStructureElement?: string;
  isExternal?: boolean;
  filename?: string;
  date?: string;
  reference?: string;
}

export interface BcfDocumentReference {
  guid?: string;
  isExternal?: boolean;
  /** 2.1: ReferencedDocument; 3.0: Url */
  referencedDocument?: string;
  /** 3.0: DocumentGuid (document stored in the archive's documents.xml). */
  documentGuid?: string;
  description?: string;
}

export interface BcfBimSnippet {
  snippetType: string;
  isExternal?: boolean;
  reference: string;
  referenceSchema: string;
}

export interface BcfTopic {
  guid: string;
  title: string;
  description?: string;
  topicType?: string;
  topicStatus?: string;
  priority?: string;
  index?: number;
  labels: string[];
  referenceLinks: string[];
  assignedTo?: string;
  dueDate?: string;
  stage?: string;
  creationDate?: string;
  creationAuthor?: string;
  modifiedDate?: string;
  modifiedAuthor?: string;
  serverAssignedId?: string;
  headerFiles: BcfHeaderFile[];
  bimSnippet?: BcfBimSnippet;
  documentReferences: BcfDocumentReference[];
  relatedTopics: string[];
  comments: BcfComment[];
  viewpoints: BcfViewpoint[];
}

export interface BcfProject {
  id: string;
  name?: string;
}

export interface BcfArchive {
  version: BcfVersion;
  project?: BcfProject;
  topics: BcfTopic[];
}

export interface BcfWarning {
  /** Path inside the archive the warning relates to, if any. */
  path?: string;
  code:
    | 'missing-version'
    | 'unknown-version'
    | 'missing-field'
    | 'invalid-guid'
    | 'invalid-date'
    | 'invalid-number'
    | 'missing-file'
    | 'parse-error'
    | 'duplicate-topic'
    | 'unexpected-structure';
  message: string;
}

export interface ReadBcfOptions {
  /** Max total uncompressed size in bytes (zip-bomb guard). Default 300 MB. */
  maxUncompressedBytes?: number;
  /** Max number of entries in the archive. Default 20 000. */
  maxEntries?: number;
  /** Load snapshot bytes into memory. Default true. */
  loadSnapshots?: boolean;
}

export interface ReadBcfResult {
  archive: BcfArchive;
  warnings: BcfWarning[];
}

export class BcfError extends Error {
  constructor(
    public readonly code: 'not-a-zip' | 'not-bcf' | 'too-large' | 'too-many-entries' | 'empty',
    message: string,
  ) {
    super(message);
    this.name = 'BcfError';
  }
}
